"use client"

/**
 * Selo do horário agendado no SOC, ao lado do nome na fila.
 * - verde com seta: aguardando chamada e passando à frente (modo "agendados
 *   primeiro", horário já chegou);
 * - cinza: agendado com horário, sem prioridade agora (horário ainda não
 *   chegou, já foi chamado/atendido ou a unidade usa tempo de espera);
 * - âmbar: agendado no próprio dia, sem horário.
 * Não aparece para quem não tem agendamento ligado.
 */

import { ArrowUp, CalendarClock } from "lucide-react"

import { cn } from "@/lib/utils"
import { formatarHorario, minutosDoHorario, type PrioridadeFila } from "@/lib/agendamentos"

export function HorarioAgendado({
    atendimentoId,
    horarios,
    minutosAgora,
    prioridade = false,
}: {
    atendimentoId: string
    horarios: Record<string, string | null>
    minutosAgora: number
    /** Está aguardando e passando à frente pela prioridade de agendados. */
    prioridade?: boolean
}) {
    if (!(atendimentoId in horarios)) return null
    const horario = horarios[atendimentoId]
    const minutos = minutosDoHorario(horario)
    const hora = formatarHorario(horario)

    let classe = "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
    let titulo = minutos !== null && minutos > minutosAgora
        ? `Agendado às ${hora} · ainda não é o horário`
        : `Agendado às ${hora}`

    if (prioridade) {
        classe = "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
        titulo = `Agendado às ${hora} · passa à frente`
    } else if (minutos === null) {
        classe = "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
        titulo = "Agendado hoje, sem horário"
    }

    const Icone = prioridade ? ArrowUp : CalendarClock

    return (
        <span title={titulo} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums", classe)}>
            <Icone className="h-3 w-3" />
            {minutos !== null ? hora : "Agendado"}
        </span>
    )
}

/**
 * Quantos pacientes da lista são agendados no SOC (ícone de agenda + número).
 * Verde quando a unidade usa "agendados primeiro" e a ordem padrão está ativa.
 */
export function OrdemFila({
    modo,
    manual,
    prioritarios,
    agendados,
}: {
    modo: PrioridadeFila
    /** O usuário clicou em outra coluna para ordenar. */
    manual: boolean
    /** Quantos aguardam chamada passando à frente. */
    prioritarios: number
    /** Quantos pacientes da lista têm agendamento ligado. */
    agendados: number
}) {
    const ativo = modo === "agendamento" && !manual
    const linhas = [`${agendados} agendado${agendados === 1 ? "" : "s"} no SOC nesta lista`]
    if (ativo) linhas.push(`${prioritarios} passando à frente agora`)
    else if (modo === "agendamento") linhas.push("Prioridade pausada: ordenado pela coluna clicada")
    else linhas.push("Fila por tempo de espera")

    return (
        <div
            title={linhas.join(" · ")}
            className={cn(
                "flex h-9 items-center gap-2 rounded-xl border bg-white px-3 shadow-sm dark:bg-black",
                ativo ? "border-emerald-300 text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-300" : "border-gray-200 text-slate-600 dark:border-gray-600 dark:text-slate-300"
            )}
        >
            <CalendarClock className="h-4 w-4" />
            <span className={cn("rounded-md px-2 py-0.5 text-xs font-black tabular-nums", ativo ? "bg-emerald-500/10" : "bg-slate-500/10")}>
                {agendados}
            </span>
        </div>
    )
}
