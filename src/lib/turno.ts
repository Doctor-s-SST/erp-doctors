/**
 * Turno do dashboard (filtro "Dia todo | Manhã | Tarde"), no fuso de São Paulo.
 * Manhã: antes das 12:00; tarde: a partir das 12:00.
 */

export type Turno = "dia" | "manha" | "tarde"

export const HORA_CORTE_TURNO = 12

export const ROTULO_TURNO: Record<Turno, string> = {
    dia: "Dia todo",
    manha: "Manhã",
    tarde: "Tarde",
}

const FORMATO_HORA = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false })

/** Hora (0-23) de um instante em São Paulo. */
export function horaSaoPaulo(iso: string): number {
    return Number(FORMATO_HORA.format(new Date(iso))) % 24
}

/** O instante (ISO) está no turno? Sem instante, só entra no "Dia todo". */
export function instanteNoTurno(iso: string | null | undefined, turno: Turno): boolean {
    if (turno === "dia") return true
    if (!iso) return false
    return (horaSaoPaulo(iso) < HORA_CORTE_TURNO) === (turno === "manha")
}

/** O horário "HH:MM" está no turno? Sem horário, só entra no "Dia todo". */
export function horarioNoTurno(horario: string | null | undefined, turno: Turno): boolean {
    if (turno === "dia") return true
    const m = String(horario ?? "").match(/^(\d{1,2}):/)
    if (!m) return false
    return (Number(m[1]) < HORA_CORTE_TURNO) === (turno === "manha")
}

/** Acrescenta o turno ao texto do período (ex.: "04/12/2026 · Manhã"). */
export function periodoComTurno(periodo: string, turno: Turno): string {
    return turno === "dia" ? periodo : `${periodo} · ${ROTULO_TURNO[turno]}`
}
