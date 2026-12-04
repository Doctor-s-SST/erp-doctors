"use client"

/**
 * Dados de agendamento para ordenar e marcar as filas (recepção e especialidades):
 * - modo: unidades.prioridade_fila ("chegada" = ordem de chegada; "agendamento" =
 *   horário agendado no SOC e chegada);
 * - horarios: atendimento_id -> horário agendado (só atendimentos já ligados);
 * - minutosAgora: hora atual em São Paulo, em minutos.
 * Atualiza a cada minuto e quando `gatilho` muda (ex.: nova ficha salva).
 */

import { useCallback, useEffect, useMemo, useState } from "react"

import { supabase } from "@/lib/supabase"
import { listarHorariosAgendados, minutosAgoraSaoPaulo, type PrioridadeFila } from "@/lib/agendamentos"

const INTERVALO_MS = 60_000

export function useAgendamentosFila(unidadeId: string | null | undefined, gatilho: string | number) {
    const [modo, setModo] = useState<PrioridadeFila>("chegada")
    const [horarios, setHorarios] = useState<Record<string, string | null>>({})
    const [minutosAgora, setMinutosAgora] = useState(0)

    const carregar = useCallback(async () => {
        if (!unidadeId) return
        try {
            // select("*"): funciona antes da migração da coluna prioridade_fila.
            const [{ data: unidade }, mapa] = await Promise.all([
                supabase.from("unidades").select("*").eq("id", unidadeId).maybeSingle(),
                listarHorariosAgendados(unidadeId).catch(() => ({})),
            ])
            setModo((unidade as { prioridade_fila?: string } | null)?.prioridade_fila === "agendamento" ? "agendamento" : "chegada")
            setHorarios(mapa)
            setMinutosAgora(minutosAgoraSaoPaulo(new Date()))
        } catch (error) {
            console.error("Erro ao carregar agendamentos da fila:", error)
        }
    }, [unidadeId])

    useEffect(() => {
        queueMicrotask(() => void carregar())
        const timer = setInterval(() => void carregar(), INTERVALO_MS)
        return () => clearInterval(timer)
    }, [carregar, gatilho])

    return useMemo(() => ({ modo, horarios, minutosAgora }), [modo, horarios, minutosAgora])
}
