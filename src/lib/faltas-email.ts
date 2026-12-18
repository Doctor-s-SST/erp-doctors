/**
 * E-mail de faltas às empresas (Relatórios > Agendamentos): destinatários e
 * variáveis. Usado na tela e na rota /api/faltas-email. O texto vem do modelo
 * "faltas" (modelos-email.ts). Ver docs/agendamentos.md.
 */

import { dataBr } from "@/lib/relatorio-agendamentos"

export const PERFIS_ENVIO_FALTAS = ["admin", "operador"]

export const MAX_DESTINATARIOS = 20

const EMAIL = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/

export function emailValido(email: string): boolean {
    return EMAIL.test(email)
}

/** Endereços separados por vírgula, ponto e vírgula ou espaço, sem repetir. */
export function separarEmails(texto: string): string[] {
    const emails = texto.split(/[\s,;]+/).filter(Boolean)
    return [...new Map(emails.map((e) => [e.toLowerCase(), e])).values()]
}

export interface DadosMensagemFaltas {
    empresa: string
    quantidade: number
    inicio: string
    fim: string
}

export function periodoBr(inicio: string, fim: string): string {
    return inicio === fim ? dataBr(inicio) : `${dataBr(inicio)} a ${dataBr(fim)}`
}

/** Valores das variáveis do modelo "faltas". */
export function valoresFaltas(d: DadosMensagemFaltas): Record<string, string> {
    return { "{empresa}": d.empresa, "{periodo}": periodoBr(d.inicio, d.fim), "{quantidade}": String(d.quantidade) }
}
