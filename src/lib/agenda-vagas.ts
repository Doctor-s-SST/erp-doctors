/**
 * Capacidade da agenda do SOC (tabela `agenda_vagas`, sincronizada pelo n8n).
 * O SOC só informa os horários livres: capacidade = vagas livres + ocupadas
 * (agendados que continuam na agenda + horários reservados sem agendado próprio).
 * Ver docs/agendamentos.md.
 */

import { supabase } from "@/lib/supabase"
import { hojeSaoPaulo } from "@/lib/agendamentos"
import { horarioNoTurno, type Turno } from "@/lib/turno"

export interface VagasDia {
    data: string
    vagas_livres: number
    /** Vagas livres por horário: { "13:40": 1 }. */
    por_horario: Record<string, number> | null
    /** Horários ocupados sem agendado próprio, por horário (reserva sem funcionário ou segundo horário). */
    reservados_por_horario?: Record<string, number> | null
}

export interface OcupacaoDia {
    data: string
    /** Vagas oferecidas (null = dia ainda não consultado no SOC). */
    capacidade: number | null
    /** Agendados mais reservados. */
    ocupadas: number
    /** Horários reservados sem agendado próprio (já incluídos em ocupadas). */
    reservados: number
    livres: number | null
    /** Ocupadas ÷ capacidade (null sem capacidade). */
    taxa: number | null
}

const DIAS_UTEIS_A_FRENTE = 4
const TAMANHO_PAGINA = 1000

/** Vagas livres do período (yyyy-mm-dd). Antes da migração, devolve vazio. */
export async function carregarVagas(unidadeId: string, inicio: string, fim: string): Promise<VagasDia[]> {
    const consultar = (colunas: string) => supabase
        .from("agenda_vagas")
        .select(colunas)
        .eq("unidade_id", unidadeId)
        .gte("data", inicio)
        .lte("data", fim)
        .order("data")

    let { data, error } = await consultar("data, vagas_livres, por_horario, reservados_por_horario")
    // Antes da migração 2026-12-18: sem a coluna dos reservados.
    if (error?.code === "42703") ({ data, error } = await consultar("data, vagas_livres, por_horario"))
    if (error) {
        // Tabela ainda não criada: a tela segue sem a capacidade.
        if (error.code === "PGRST205" || error.code === "42P01") return []
        throw error
    }
    return (data || []) as unknown as VagasDia[]
}

/** Vagas livres do dia no turno. */
export function livresNoTurno(vagas: VagasDia, turno: Turno): number {
    if (turno === "dia") return vagas.vagas_livres
    return Object.entries(vagas.por_horario ?? {})
        .reduce((total, [horario, quantidade]) => total + (horarioNoTurno(horario, turno) ? Number(quantidade) : 0), 0)
}

/** Horários reservados do dia no turno. */
export function reservadosNoTurno(vagas: VagasDia, turno: Turno): number {
    return Object.entries(vagas.reservados_por_horario ?? {})
        .reduce((total, [horario, quantidade]) => total + (horarioNoTurno(horario, turno) ? Number(quantidade) : 0), 0)
}

/** agendados: que continuam na agenda; reservados: horários ocupados sem agendado próprio. */
export function calcularOcupacao(data: string, agendados: number, livres: number | null, reservados = 0): OcupacaoDia {
    const ocupadas = agendados + reservados
    const capacidade = livres === null ? null : livres + ocupadas
    return { data, capacidade, ocupadas, reservados, livres, taxa: capacidade ? ocupadas / capacidade : null }
}

/** Dias de hoje até 4 dias úteis à frente (fim de semana incluído). */
export function diasDaAgendaFutura(agora: Date = new Date()): string[] {
    const dias = [hojeSaoPaulo(agora)]
    const cursor = new Date(`${dias[0]}T12:00:00Z`)
    for (let uteis = 0; uteis < DIAS_UTEIS_A_FRENTE;) {
        cursor.setUTCDate(cursor.getUTCDate() + 1)
        dias.push(cursor.toISOString().slice(0, 10))
        if (cursor.getUTCDay() !== 0 && cursor.getUTCDay() !== 6) uteis++
    }
    return dias
}

/** Ocupação de hoje até 4 dias úteis à frente; fim de semana só se tiver agenda. */
export async function carregarAgendaFutura(unidadeId: string, turno: Turno): Promise<OcupacaoDia[]> {
    const dias = diasDaAgendaFutura()
    const inicio = dias[0]
    const fim = dias[dias.length - 1]

    const carregarOcupadas = async () => {
        const linhas: { data: string; horario: string | null }[] = []
        for (let de = 0; ; de += TAMANHO_PAGINA) {
            const { data, error } = await supabase
                .from("agendamentos")
                .select("data, horario")
                .eq("unidade_id", unidadeId)
                .gte("data", inicio)
                .lte("data", fim)
                .is("removido_soc_em", null)
                .order("id")
                .range(de, de + TAMANHO_PAGINA - 1)
            if (error) throw error
            linhas.push(...(data || []))
            if (!data || data.length < TAMANHO_PAGINA) return linhas
        }
    }

    const [vagas, agendados] = await Promise.all([carregarVagas(unidadeId, inicio, fim), carregarOcupadas()])
    const vagasPorDia = new Map(vagas.map((v) => [v.data, v]))
    const ocupadasPorDia = new Map<string, number>()
    for (const a of agendados) {
        if (horarioNoTurno(a.horario, turno)) ocupadasPorDia.set(a.data, (ocupadasPorDia.get(a.data) ?? 0) + 1)
    }

    return dias
        .map((data) => {
            const v = vagasPorDia.get(data)
            return calcularOcupacao(data, ocupadasPorDia.get(data) ?? 0, v ? livresNoTurno(v, turno) : null, v ? reservadosNoTurno(v, turno) : 0)
        })
        .filter((d) => {
            const diaSemana = new Date(`${d.data}T12:00:00Z`).getUTCDay()
            return (diaSemana !== 0 && diaSemana !== 6) || d.ocupadas > 0 || !!d.capacidade
        })
}
