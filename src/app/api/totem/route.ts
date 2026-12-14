import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/api-auth";
import { createClient } from "@/lib/server-supabase";
import { confirmarTotem, consultarTotem, type FuncionarioSoc, type ServicosSoc } from "@/lib/totem";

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
                return (Array.isArray(r.sequenciais) ? r.sequenciais : []).map(String);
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
                return { sequencial, exames, semMedico: r.sem_medico === true, falhasResultado };
            }
            : null,
    };
}

/**
 * Autoatendimento do totem.
 * - acao "consultar": diz o que acontecerá com o CPF (não grava nada);
 * - acao "confirmar": cria o atendimento com o nome (ver src/lib/totem.ts).
 * A resposta nunca traz dados pessoais além do primeiro nome.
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

        return NextResponse.json({ error: "Ação inválida: use \"consultar\" ou \"confirmar\"." }, { status: 400 });
    } catch (error) {
        console.error("Erro na rota do totem:", error);
        return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 });
    }
}
