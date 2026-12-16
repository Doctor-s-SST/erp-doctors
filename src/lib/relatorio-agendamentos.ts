/**
 * Relatórios > Agendamentos: agendados do SOC com o comparecimento, para a
 * lista analítica, os resumos e o Excel. As regras são as do dashboard
 * (lib/indicadores-agendamento.ts). Ver docs/agendamentos.md.
 */

import { supabase } from "@/lib/supabase"
import { hojeSaoPaulo, minutosAgoraSaoPaulo, minutosDoHorario, normalizarBusca, rotuloTipoCompromisso } from "@/lib/agendamentos"
import { horarioNoTurno, type Turno } from "@/lib/turno"
import { paginar, TOLERANCIA_PONTUALIDADE_MIN } from "@/lib/indicadores-agendamento"

export type SituacaoComparecimento = "compareceu" | "falta" | "pendente" | "cancelado"

export const ROTULO_SITUACAO: Record<SituacaoComparecimento, string> = {
    compareceu: "Compareceu",
    falta: "Falta",
    pendente: "Pendente",
    cancelado: "Cancelado / remarcado",
}

interface AtendimentoLigado {
    senha_codigo: string | null
    created_at: string | null
}

interface LinhaBanco {
    id: string
    data: string
    horario: string | null
    codigo_empresa: string
    nome_empresa: string | null
    codigo_funcionario: string
    nome: string | null
    tipo_compromisso: number | null
    sequencial_ficha: string | null
    atendimento_id: string | null
    removido_soc_em: string | null
    atendimentos: AtendimentoLigado | AtendimentoLigado[] | null
}

export interface LinhaRelatorio {
    id: string
    data: string
    horario: string | null
    codigoEmpresa: string
    empresa: string
    codigoFuncionario: string
    nome: string
    tipo: string
    tipoRotulo: string
    sequencial: string | null
    situacao: SituacaoComparecimento
    senha: string | null
    /** Hora da chegada (emissão da senha). */
    chegada: string | null
    /** Chegada − horário agendado, em minutos (negativo = adiantado). */
    diferencaMin: number | null
    pontualidade: "Adiantado" | "No horário" | "Atrasado" | null
}

export interface ResumoRelatorio {
    chave: string
    rotulo: string
    agendados: number
    compareceram: number
    faltas: number
    pendentes: number
    cancelados: number
    taxaComparecimento: number | null
    taxaFalta: number | null
}

export interface FiltrosRelatorio {
    empresas: string[]
    tipos: string[]
    situacoes: SituacaoComparecimento[]
    busca: string
    /** Pelo horário agendado; sem horário, pela chegada. */
    turno: Turno
}

const FORMATO_HORA = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })

function situacaoDe(a: LinhaBanco, hoje: string): SituacaoComparecimento {
    if (a.atendimento_id) return "compareceu"
    if (a.removido_soc_em) return "cancelado"
    return a.data < hoje ? "falta" : "pendente"
}

function montarLinha(a: LinhaBanco, hoje: string): LinhaRelatorio {
    const atendimento = Array.isArray(a.atendimentos) ? a.atendimentos[0] ?? null : a.atendimentos
    const chegada = atendimento?.created_at ?? null
    const agendado = minutosDoHorario(a.horario)
    const diferencaMin = chegada && agendado !== null ? minutosAgoraSaoPaulo(new Date(chegada)) - agendado : null

    return {
        id: a.id,
        data: a.data,
        horario: a.horario,
        codigoEmpresa: a.codigo_empresa,
        empresa: a.nome_empresa || `Empresa ${a.codigo_empresa}`,
        codigoFuncionario: a.codigo_funcionario,
        nome: a.nome || "—",
        tipo: String(a.tipo_compromisso ?? 0),
        tipoRotulo: a.tipo_compromisso ? rotuloTipoCompromisso(a.tipo_compromisso) : "Sem tipo",
        sequencial: a.sequencial_ficha,
        situacao: situacaoDe(a, hoje),
        senha: atendimento?.senha_codigo ?? null,
        chegada: chegada ? FORMATO_HORA.format(new Date(chegada)) : null,
        diferencaMin,
        pontualidade: diferencaMin === null
            ? null
            : diferencaMin < -TOLERANCIA_PONTUALIDADE_MIN
                ? "Adiantado"
                : diferencaMin > TOLERANCIA_PONTUALIDADE_MIN ? "Atrasado" : "No horário",
    }
}

/** Agendamentos do período (yyyy-mm-dd), por data, horário e nome. */
export async function carregarRelatorioAgendamentos(unidadeId: string, inicio: string, fim: string): Promise<LinhaRelatorio[]> {
    const linhas = await paginar<LinhaBanco>((de, ate) => supabase
        .from("agendamentos")
        .select("id, data, horario, codigo_empresa, nome_empresa, codigo_funcionario, nome, tipo_compromisso, sequencial_ficha, atendimento_id, removido_soc_em, atendimentos(senha_codigo, created_at)")
        .eq("unidade_id", unidadeId)
        .gte("data", inicio)
        .lte("data", fim)
        .order("id")
        .range(de, ate))

    const hoje = hojeSaoPaulo()
    return linhas.map((a) => montarLinha(a, hoje)).sort((a, b) =>
        a.data.localeCompare(b.data)
        || (a.horario ?? "99").localeCompare(b.horario ?? "99")
        || a.nome.localeCompare(b.nome, "pt-BR")
    )
}

/** Lista vazia em empresas, tipos ou situações = todos. */
export function filtrarRelatorio(linhas: LinhaRelatorio[], f: FiltrosRelatorio): LinhaRelatorio[] {
    const termo = normalizarBusca(f.busca)
    return linhas.filter((l) =>
        (!f.empresas.length || f.empresas.includes(l.codigoEmpresa))
        && (!f.tipos.length || f.tipos.includes(l.tipo))
        && (!f.situacoes.length || f.situacoes.includes(l.situacao))
        && horarioNoTurno(l.horario ?? l.chegada, f.turno)
        && (!termo || normalizarBusca(l.nome).includes(termo) || (l.sequencial ?? "").includes(termo) || normalizarBusca(l.senha) === termo || l.codigoFuncionario === termo)
    )
}

function resumoVazio(chave: string, rotulo: string): ResumoRelatorio {
    return { chave, rotulo, agendados: 0, compareceram: 0, faltas: 0, pendentes: 0, cancelados: 0, taxaComparecimento: null, taxaFalta: null }
}

/** Conta por grupo. Cancelados ficam fora dos agendados e das taxas; pendentes, só das taxas. */
export function resumir(linhas: LinhaRelatorio[], grupo: (l: LinhaRelatorio) => { chave: string; rotulo: string }): ResumoRelatorio[] {
    const mapa = new Map<string, ResumoRelatorio>()
    for (const l of linhas) {
        const { chave, rotulo } = grupo(l)
        const r = mapa.get(chave) ?? resumoVazio(chave, rotulo)
        mapa.set(chave, r)
        if (l.situacao === "cancelado") {
            r.cancelados++
            continue
        }
        r.agendados++
        if (l.situacao === "compareceu") r.compareceram++
        else if (l.situacao === "falta") r.faltas++
        else r.pendentes++
    }
    for (const r of mapa.values()) {
        const encerrados = r.compareceram + r.faltas
        if (!encerrados) continue
        r.taxaComparecimento = r.compareceram / encerrados
        r.taxaFalta = r.faltas / encerrados
    }
    return [...mapa.values()]
}

export function totalizar(linhas: LinhaRelatorio[]): ResumoRelatorio {
    return resumir(linhas, () => ({ chave: "total", rotulo: "Total" }))[0] ?? resumoVazio("total", "Total")
}

export function dataBr(iso: string): string {
    return iso.split("-").reverse().join("/")
}
