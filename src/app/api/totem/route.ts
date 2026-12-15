import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/api-auth";
import { createClient } from "@/lib/server-supabase";
import { confirmarTotem, consultarRiscosPorCpf, consultarTotem, type FuncionarioSoc, type RiscoSoc, type ServicosSoc } from "@/lib/totem";

/** Perfis que podem usar o autoatendimento (o mesmo do proxy de /totem). */
const PERFIS_TOTEM = ["admin", "totem"];

async function chamarN8n(url: string, corpo: Record<string, unknown>): Promise<Record<string, unknown>> {
    const resposta = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "x-api-key": process.env.N8N_API_KEY!,
        },
        body: JSON.stringify(corpo),
    });
    if (!resposta.ok) throw new Error(`n8n respondeu ${resposta.status}`);
    return resposta.json();
}

/**
 * Serviços do SOC. A ficha usa o workflow da recepção (`extracao_aso_sequencial`);
 * ficha do dia, cadastro por CPF e pedido de exame usam o workflow `totem_soc`
 * (N8N_WEBHOOK_TOTEM_URL). Sem essa variável, o totem segue só com a agenda.
 */
function servicosSoc(unidadeId: string): ServicosSoc {
    const urlTotem = process.env.N8N_WEBHOOK_TOTEM_URL;

    return {
        importarFicha: async (sequencial) => chamarN8n(process.env.N8N_WEBHOOK_SEQUENCIAL_URL!, { sequencial }),

        fichasDoDia: urlTotem
            ? async ({ codigoEmpresa, codigoFuncionario }) => {
                const r = await chamarN8n(urlTotem, {
                    acao: "fichas_do_dia",
                    unidade_id: unidadeId,
                    codigo_empresa: codigoEmpresa,
                    codigo_funcionario: codigoFuncionario,
                });
                if (r.ok !== true) throw new Error(String(r.erro ?? "Falha ao buscar a ficha do dia"));
                const exames = new Map((Array.isArray(r.fichas) ? r.fichas : [])
                    .map((f: { sequencial?: unknown; exames?: unknown }) => [String(f?.sequencial ?? ""), (Array.isArray(f?.exames) ? f.exames : []).map(String)]));
                return (Array.isArray(r.sequenciais) ? r.sequenciais : []).map(String)
                    .map((sequencial) => ({ sequencial, exames: exames.get(sequencial) ?? [] }));
            }
            : null,

        cadastroPorCpf: urlTotem
            ? async (cpf) => {
                const r = await chamarN8n(urlTotem, { acao: "cadastro_cpf", unidade_id: unidadeId, cpf });
                if (r.ok !== true) throw new Error(String(r.erro ?? "Falha no cadastro por CPF"));
                return (Array.isArray(r.funcionarios) ? r.funcionarios : []) as FuncionarioSoc[];
            }
            : null,

        incluirPedidoExame: urlTotem
            ? async ({ codigoEmpresa, codigoFuncionario, tipoExame }) => {
                const r = await chamarN8n(urlTotem, {
                    acao: "incluir_pedido",
                    unidade_id: unidadeId,
                    codigo_empresa: codigoEmpresa,
                    codigo_funcionario: codigoFuncionario,
                    tipo_exame: tipoExame,
                });
                const sequencial = String(r.sequencial_ficha ?? "").trim();
                if (r.ok !== true || !sequencial) throw new Error(String(r.erro ?? "SOC não devolveu o sequencial"));
                const exames = (Array.isArray(r.exames) ? r.exames : []).map(String).filter(Boolean);
                const falhasResultado = (Array.isArray(r.falhas_resultado) ? r.falhas_resultado : [])
                    .map((f: { exame?: unknown; erro?: unknown }) => ({ exame: String(f?.exame ?? ""), erro: String(f?.erro ?? "") }));
                if (falhasResultado.length > 0) console.warn("Totem: data de resultado não gravada no SOC:", falhasResultado);
                const falhaAso = r.falha_aso ? String(r.falha_aso) : null;
                if (falhaAso) console.warn("Totem: ASO não gravado no SOC:", falhaAso);
                return { sequencial, exames, semMedico: r.sem_medico === true, falhasResultado, falhaAso, asoSemParecer: r.parecer_aso === "BRANCO", semConfirmacao: false };
            }
            : null,

        riscos: urlTotem
            ? async ({ codigoEmpresa, codigoFuncionario }) => {
                const r = await chamarN8n(urlTotem, {
                    acao: "riscos",
                    unidade_id: unidadeId,
                    codigo_empresa: codigoEmpresa,
                    codigo_funcionario: codigoFuncionario,
                });
                if (r.ok !== true) throw new Error(String(r.erro ?? "Falha ao consultar os riscos"));
                return (Array.isArray(r.riscos) ? r.riscos : []) as RiscoSoc[];
            }
            : null,
    };
}

/**
 * Autoatendimento do totem.
 * - acao "consultar": diz o que acontecerá com o CPF (não grava nada);
 * - acao "confirmar": cria o atendimento com o nome (ver src/lib/totem.ts);
 * - acao "riscos" (só admin): riscos do SOC de cada cadastro do CPF, para a
 *   configuração do formulário psicossocial (Unidade > Totem).
 * Consultar e confirmar nunca trazem dados pessoais além do primeiro nome.
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthSession();
        if (!auth.authorized) return auth.response;
        if (!PERFIS_TOTEM.includes(auth.profile?.role ?? "")) {
            return NextResponse.json({ error: "Acesso negado: perfil sem acesso ao totem." }, { status: 403 });
        }

        const body = await req.json().catch(() => ({}));
        const { acao, cpf, preferencial } = body as { acao?: string; cpf?: string; preferencial?: boolean };
        const supabase = await createClient();

        if (acao === "consultar") {
            return NextResponse.json(await consultarTotem(supabase, auth.unidadeId, cpf));
        }
        if (acao === "confirmar") {
            return NextResponse.json(await confirmarTotem(supabase, auth.unidadeId, cpf, preferencial === true, servicosSoc(auth.unidadeId)));
        }

        if (acao === "riscos") {
            if (auth.profile?.role !== "admin") {
                return NextResponse.json({ error: "Acesso negado: só o admin consulta os riscos." }, { status: 403 });
            }
            return NextResponse.json(await consultarRiscosPorCpf(cpf, servicosSoc(auth.unidadeId)));
        }

        return NextResponse.json({ error: "Ação inválida: use \"consultar\", \"confirmar\" ou \"riscos\"." }, { status: 400 });
    } catch (error) {
        console.error("Erro na rota do totem:", error);
        return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 });
    }
}
