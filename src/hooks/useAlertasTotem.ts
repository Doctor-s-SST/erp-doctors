"use client"

/**
 * Avisos dos atendimentos criados pelo totem hoje (atendimentos.alertas_totem):
 * atendimento_id -> lista de { tipo, texto }. Só para a Chamada de Senhas (recepção).
 * Atualiza a cada minuto e quando `gatilho` muda (ex.: chegou senha nova).
 * Sem a coluna (migração 2026-12-14_totem_alertas.sql não rodada), fica vazio.
 */

import { useCallback, useEffect, useState } from "react"

import { supabase } from "@/lib/supabase"
import type { AlertaTotem } from "@/lib/totem"

const INTERVALO_MS = 60_000
const FUSO = "America/Sao_Paulo"

/** Início do dia em São Paulo, em ISO (os atendimentos são do dia). */
function inicioDoDia(): string {
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())
    return `${hoje}T00:00:00-03:00`
}

export function useAlertasTotem(unidadeId: string | null | undefined, gatilho: string | number) {
    const [alertas, setAlertas] = useState<Record<string, AlertaTotem[]>>({})

    const carregar = useCallback(async () => {
        if (!unidadeId) return
        const { data, error } = await supabase
            .from("atendimentos")
            .select("id, alertas_totem")
            .eq("unidade_id", unidadeId)
            .gte("created_at", inicioDoDia())
            .not("alertas_totem", "is", null)
        if (error) return
        const mapa: Record<string, AlertaTotem[]> = {}
        for (const linha of (data || []) as { id: string; alertas_totem: unknown }[]) {
            if (Array.isArray(linha.alertas_totem) && linha.alertas_totem.length > 0) mapa[linha.id] = linha.alertas_totem as AlertaTotem[]
        }
        setAlertas(mapa)
    }, [unidadeId])

    useEffect(() => {
        queueMicrotask(() => void carregar())
        const timer = setInterval(() => void carregar(), INTERVALO_MS)
        return () => clearInterval(timer)
    }, [carregar, gatilho])

    return alertas
}
