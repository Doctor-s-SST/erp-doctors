/**
 * Indicadores do time de agendamento (fase 4, docs/agendamentos.md).
 * Compara os agendamentos do SOC (tabela `agendamentos`) com os atendimentos
 * do período: comparecimento, não comparecimento, encaixe, agendado no dia,
 * pontualidade, cancelados e agendados por faixa de horário × corpo médico.
 * Capacidade e adesão à agenda: horários livres do SOC (lib/agenda-vagas.ts).
 * Tudo no fuso de São Paulo. Filtro de turno (manhã/tarde) em lib/turno.ts.
 */

import { carregarVagas, livresNoTurno, reservadosNoTurno, type VagasDia } from "@/lib/agenda-vagas"
import { supabase } from "@/lib/supabase"
import { hojeSaoPaulo, minutosAgoraSaoPaulo, minutosDoHorario, rotuloTipoCompromisso } from "@/lib/agendamentos"
import { HORA_CORTE_TURNO, horaSaoPaulo, horarioNoTurno, instanteNoTurno, type Turno } from "@/lib/turno"

const TAMANHO_PAGINA = 1000
/** Diferença entre chegada e horário agendado considerada "no horário" (min). */
export const TOLERANCIA_PONTUALIDADE_MIN = 15
/** Faixas de horário exibidas (hora cheia). */
const HORA_INICIAL = 6
const HORA_FINAL = 19

interface LinhaAgendamento {
    data: string
    horario: string | null
    codigo_empresa: string
    nome_empresa: string | null
    tipo_compromisso: number | null
    atendimento_id: string | null
    removido_soc_em: string | null
    primeira_sincronizacao_em: string | null
}

interface LinhaAtendimento {
    id: string
    created_at: string
    status: string | null
}

/** Exame iniciado por um profissional (para saber quem atendeu em cada hora). */
interface LinhaExameIniciado {
    profissional: string | null
    iniciado_em: string
}

export interface DadosIndicadoresAgendamento {
    agendamentos: LinhaAgendamento[]
    atendimentos: LinhaAtendimento[]
    exames: LinhaExameIniciado[]
    vagas: VagasDia[]
}

export async function paginar<T>(consulta: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
    const linhas: T[] = []
    for (let pagina = 0; ; pagina++) {
        const { data, error } = await consulta(pagina * TAMANHO_PAGINA, (pagina + 1) * TAMANHO_PAGINA - 1)
        if (error) throw error
        linhas.push(...(data || []))
        if (!data || data.length < TAMANHO_PAGINA) break
    }
    return linhas
}

/** Início do dia seguinte (yyyy-mm-dd). */
export function diaSeguinte(data: string): string {
    const d = new Date(`${data}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
}

/** Carrega agendamentos, atendimentos e exames iniciados (inicio e fim: yyyy-mm-dd). */
export async function carregarIndicadoresAgendamento(unidadeId: string, inicio: string, fim: string): Promise<DadosIndicadoresAgendamento> {
    // Brasil sem horário de verão: o dia de São Paulo é UTC-3.
    const inicioTs = `${inicio}T00:00:00-03:00`
    const fimTs = `${diaSeguinte(fim)}T00:00:00-03:00`

    const [agendamentos, atendimentos, exames, vagas] = await Promise.all([
        paginar<LinhaAgendamento>((de, ate) => supabase
            .from("agendamentos")
            .select("data, horario, codigo_empresa, nome_empresa, tipo_compromisso, atendimento_id, removido_soc_em, primeira_sincronizacao_em")
            .eq("unidade_id", unidadeId)
            .gte("data", inicio)
            .lte("data", fim)
            .order("id")
            .range(de, ate)),
        paginar<LinhaAtendimento>((de, ate) => supabase
            .from("atendimentos")
            .select("id, created_at, status")
            .eq("unidade_id", unidadeId)
            .gte("created_at", inicioTs)
            .lt("created_at", fimTs)
            .order("id")
            .range(de, ate)),
        paginar<LinhaExameIniciado>((de, ate) => supabase
            .from("atendimento_exames")
            .select("profissional, iniciado_em")
            .eq("unidade_id", unidadeId)
            .gte("iniciado_em", inicioTs)
            .lt("iniciado_em", fimTs)
            .order("id")
            .range(de, ate)),
        carregarVagas(unidadeId, inicio, fim),
    ])

    return { agendamentos, atendimentos, exames, vagas }
}

// ---------------------------------------------------------------- cálculo

const FORMATO_DATA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" })

export function dataSaoPaulo(iso: string): string {
    return FORMATO_DATA.format(new Date(iso))
}

export interface ContagemComparecimento {
    agendados: number
    compareceram: number
    faltas: number
    /** Agendados de hoje (ou futuros) que ainda não chegaram: fora das taxas. */
    pendentes: number
}

export interface LinhaRecorte extends ContagemComparecimento {
    chave: string
    rotulo: string
    taxaComparecimento: number | null
    taxaFalta: number | null
}

export interface LinhaDia extends ContagemComparecimento {
    data: string
    cancelados: number
    encaixes: number
    atendimentos: number
    /** Agendados que continuam na agenda do SOC (ocupam vaga). */
    ocupadas: number
    /** Vagas oferecidas: livres + ocupadas + reservadas (null = dia sem consulta de vagas). */
    capacidade: number | null
}

export interface LinhaFaixa {
    faixa: string
    /** Médias por dia com movimento no período. */
    agendados: number
    chegadas: number
    /** Média de profissionais diferentes que iniciaram algum exame na faixa (real). */
    atendendo: number
    /** Agendados por profissional atendendo (null se ninguém atendeu). */
    agendadosPorProfissional: number | null
    /** Houve agendados e chegadas na faixa, mas nenhum profissional atendeu. */
    semProfissional: boolean
}

export interface IndicadoresAgendamento extends ContagemComparecimento {
    /** Pendentes de hoje cujo horário (mais a tolerância) já passou: prováveis faltas. */
    atrasadosHoje: number
    taxaComparecimento: number | null
    taxaFalta: number | null
    cancelados: number
    agendadosNoDia: number
    atendimentos: number
    encaixes: number
    taxaEncaixe: number | null
    pontualidade: { adiantados: number; noHorario: number; atrasados: number }
    /** Só dos dias com consulta de vagas no SOC; capacidade null se não houver nenhum. */
    agenda: { capacidade: number | null; livres: number; ocupadas: number; adesao: number | null; dias: number; diasSemVagas: number }
    porDia: LinhaDia[]
    porFaixa: LinhaFaixa[]
    porEmpresa: LinhaRecorte[]
    porTipo: LinhaRecorte[]
}

function taxa(parte: number, total: number): number | null {
    return total > 0 ? parte / total : null
}

function novaContagem(): ContagemComparecimento {
    return { agendados: 0, compareceram: 0, faltas: 0, pendentes: 0 }
}

/** Médias por faixa em números inteiros. */
function arredondar(valor: number): number {
    return Math.round(valor)
}

/**
 * - Agendado: está na agenda do SOC (ou saiu dela, mas o paciente veio).
 * - Compareceu: agendamento ligado a um atendimento.
 * - Falta: agendado de dia já encerrado sem atendimento.
 * - Cancelado/remarcado: saiu da agenda do SOC e o paciente não veio.
 * - Encaixe: atendimento (não cancelado) sem agendamento ligado.
 * Turno: agendamento pelo horário agendado (sem horário, pela chegada);
 * atendimento pela emissão da senha.
 */
export function calcularIndicadoresAgendamento(
    dados: DadosIndicadoresAgendamento,
    turno: Turno = "dia",
    agora: Date = new Date()
): IndicadoresAgendamento {
    const hoje = hojeSaoPaulo(agora)
    const total = novaContagem()
    let cancelados = 0
    let agendadosNoDia = 0
    let atrasadosHoje = 0
    const minutosAgora = minutosAgoraSaoPaulo(agora)
    const pontualidade = { adiantados: 0, noHorario: 0, atrasados: 0 }

    const dias = new Map<string, LinhaDia>()
    const dia = (data: string) => {
        let linha = dias.get(data)
        if (!linha) {
            linha = { data, ...novaContagem(), cancelados: 0, encaixes: 0, atendimentos: 0, ocupadas: 0, capacidade: null }
            dias.set(data, linha)
        }
        return linha
    }
    const empresas = new Map<string, LinhaRecorte>()
    const tipos = new Map<string, LinhaRecorte>()
    const recorte = (mapa: Map<string, LinhaRecorte>, chave: string, rotulo: string) => {
        let linha = mapa.get(chave)
        if (!linha) {
            linha = { chave, rotulo, ...novaContagem(), taxaComparecimento: null, taxaFalta: null }
            mapa.set(chave, linha)
        }
        return linha
    }
    const agendadosPorHora = new Map<number, number>()
    const chegadasPorHora = new Map<number, number>()

    const chegadaPorAtendimento = new Map(dados.atendimentos.map((a) => [a.id, a.created_at]))
    const vinculados = new Set<string>()

    for (const a of dados.agendamentos) {
        const veio = !!a.atendimento_id
        if (veio) vinculados.add(a.atendimento_id as string)
        const chegada = veio ? chegadaPorAtendimento.get(a.atendimento_id as string) : undefined

        const noTurno = a.horario ? horarioNoTurno(a.horario, turno) : instanteNoTurno(chegada, turno)
        if (!noTurno) continue

        if (a.removido_soc_em && !veio) {
            cancelados++
            dia(a.data).cancelados++
            continue
        }

        const contagens = [
            total,
            dia(a.data),
            recorte(empresas, a.codigo_empresa, a.nome_empresa || `Empresa ${a.codigo_empresa}`),
            recorte(tipos, String(a.tipo_compromisso ?? 0), rotuloTipoCompromisso(a.tipo_compromisso)),
        ]
        for (const c of contagens) {
            c.agendados++
            if (veio) c.compareceram++
            else if (a.data < hoje) c.faltas++
            else c.pendentes++
        }

        if (!a.removido_soc_em) dia(a.data).ocupadas++

        const minutosHorario = minutosDoHorario(a.horario)
        if (!veio && a.data === hoje && minutosHorario !== null && minutosHorario + TOLERANCIA_PONTUALIDADE_MIN < minutosAgora) atrasadosHoje++

        // Agendado no próprio dia: apareceu na agenda pela primeira vez na data do agendamento.
        // Registro sem a primeira sincronização (antigo): conta se ficou sem horário, como antes.
        if (a.primeira_sincronizacao_em ? dataSaoPaulo(a.primeira_sincronizacao_em) >= a.data : !a.horario) agendadosNoDia++

        const minutosAgendado = minutosDoHorario(a.horario)
        if (minutosAgendado !== null) {
            const hora = Math.floor(minutosAgendado / 60)
            agendadosPorHora.set(hora, (agendadosPorHora.get(hora) ?? 0) + 1)
        }

        if (chegada && minutosAgendado !== null) {
            const diferenca = minutosAgoraSaoPaulo(new Date(chegada)) - minutosAgendado
            if (diferenca < -TOLERANCIA_PONTUALIDADE_MIN) pontualidade.adiantados++
            else if (diferenca > TOLERANCIA_PONTUALIDADE_MIN) pontualidade.atrasados++
            else pontualidade.noHorario++
        }
    }

    let atendimentos = 0
    let encaixes = 0
    for (const at of dados.atendimentos) {
        if (at.status === "CANCELADO" || !instanteNoTurno(at.created_at, turno)) continue
        const linha = dia(dataSaoPaulo(at.created_at))
        atendimentos++
        linha.atendimentos++
        if (!vinculados.has(at.id)) {
            encaixes++
            linha.encaixes++
        }
        const hora = horaSaoPaulo(at.created_at)
        chegadasPorHora.set(hora, (chegadasPorHora.get(hora) ?? 0) + 1)
    }

    // Capacidade: o SOC só informa as vagas livres; somam-se as ocupadas (agendados e
    // horários reservados sem agendado próprio).
    const agenda = { capacidade: null as number | null, livres: 0, ocupadas: 0, adesao: null as number | null, dias: 0, diasSemVagas: 0 }
    for (const v of dados.vagas) {
        const livres = livresNoTurno(v, turno)
        const ocupadas = (dias.get(v.data)?.ocupadas ?? 0) + reservadosNoTurno(v, turno)
        if (!livres && !ocupadas) continue // sem agenda no dia (ex.: domingo)
        dia(v.data).capacidade = livres + ocupadas
        agenda.capacidade = (agenda.capacidade ?? 0) + livres + ocupadas
        agenda.livres += livres
        agenda.ocupadas += ocupadas
        agenda.dias++
    }
    agenda.adesao = agenda.capacidade ? agenda.ocupadas / agenda.capacidade : null
    agenda.diasSemVagas = [...dias.values()].filter((d) => d.agendados > 0 && d.capacidade === null).length

    // Profissionais que realmente atenderam: distintos por dia e hora.
    const atendendoPorDiaHora = new Map<string, Set<string>>()
    for (const e of dados.exames) {
        const nome = (e.profissional ?? "").trim().toLowerCase()
        if (!nome || !e.iniciado_em) continue
        const chave = `${dataSaoPaulo(e.iniciado_em)}|${horaSaoPaulo(e.iniciado_em)}`
        let conjunto = atendendoPorDiaHora.get(chave)
        if (!conjunto) {
            conjunto = new Set()
            atendendoPorDiaHora.set(chave, conjunto)
        }
        conjunto.add(nome)
    }
    const atendendoPorHora = new Map<number, number>()
    for (const [chave, conjunto] of atendendoPorDiaHora) {
        const hora = Number(chave.split("|")[1])
        atendendoPorHora.set(hora, (atendendoPorHora.get(hora) ?? 0) + conjunto.size)
    }

    // Médias por dia com movimento (agendamentos ou atendimentos).
    const qtdDias = Math.max(1, [...dias.values()].filter((d) => d.agendados || d.atendimentos).length)
    const horaInicial = turno === "tarde" ? HORA_CORTE_TURNO : HORA_INICIAL
    const horaFinal = turno === "manha" ? HORA_CORTE_TURNO - 1 : HORA_FINAL
    const porFaixa: LinhaFaixa[] = []
    for (let hora = horaInicial; hora <= horaFinal; hora++) {
        const agendados = (agendadosPorHora.get(hora) ?? 0) / qtdDias
        const chegadas = (chegadasPorHora.get(hora) ?? 0) / qtdDias
        const atendendo = (atendendoPorHora.get(hora) ?? 0) / qtdDias
        porFaixa.push({
            faixa: `${String(hora).padStart(2, "0")}h`,
            agendados: arredondar(agendados),
            chegadas: arredondar(chegadas),
            atendendo: arredondar(atendendo),
            agendadosPorProfissional: atendendo > 0 ? arredondar(agendados / atendendo) : null,
            semProfissional: agendados > 0 && chegadas > 0 && atendendo === 0,
        })
    }

    const finalizarRecorte = (mapa: Map<string, LinhaRecorte>) =>
        [...mapa.values()]
            .map((l) => ({
                ...l,
                taxaComparecimento: taxa(l.compareceram, l.compareceram + l.faltas),
                taxaFalta: taxa(l.faltas, l.compareceram + l.faltas),
            }))
            .sort((a, b) => b.agendados - a.agendados)

    const encerrados = total.compareceram + total.faltas

    return {
        ...total,
        atrasadosHoje,
        taxaComparecimento: taxa(total.compareceram, encerrados),
        taxaFalta: taxa(total.faltas, encerrados),
        cancelados,
        agendadosNoDia,
        atendimentos,
        encaixes,
        taxaEncaixe: taxa(encaixes, atendimentos),
        pontualidade,
        agenda,
        porDia: [...dias.values()].sort((a, b) => a.data.localeCompare(b.data)),
        porFaixa,
        porEmpresa: finalizarRecorte(empresas),
        porTipo: finalizarRecorte(tipos),
    }
}

export function formatarPercentual(valor: number | null): string {
    return valor === null ? "—" : `${Math.round(valor * 100)}%`
}
