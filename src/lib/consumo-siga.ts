/**
 * Consumo do SIGA da unidade do usuário logado, medido no banco: senhas emitidas
 * (atendimentos), envios de ASO (pacientes_assinatura_logs) e logins ativos (profiles).
 */

import { addMonths, format, startOfMonth } from "date-fns"

import { supabase } from "@/lib/supabase"
import type { ContratoSiga, Modalidade, Plano } from "@/lib/contrato-siga"

/** Ações do log que são um e-mail de ASO enviado à empresa. */
export const ACOES_ENVIO_ASO = ["ENVIADO", "ENVIADO_DIRETO", "REENVIAR-ASO"] as const
/** Papéis de equipamento: não contam como usuário. */
const PAPEIS_EQUIPAMENTO = ["painel", "totem"]

export interface UnidadeContrato {
    id: string
    nome: string
    contrato: ContratoSiga
    /** Sem contrato no banco: os parâmetros são uma simulação na tela. */
    cadastrado: boolean
}

export interface ConsumoMes {
    /** yyyy-MM */
    mes: string
    senhas: number
    asos: number
    asosPorAcao: Record<string, number>
}

export interface FotoAtual {
    logins: number
    loginsEquipamento: number
    paineisLogins: number
    unidades: number
}

type ErroSupabase = { code?: string; message?: string } | null

const faltaObjeto = (e: ErroSupabase) => !!e && ["42P01", "42703", "PGRST204", "PGRST205"].includes(e.code ?? "")

/** Unidade do usuário logado e o contrato dela; sem contrato (ou sem a migração), uma simulação. */
export async function carregarUnidadeLogada(): Promise<UnidadeContrato> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error("Sessão expirada.")
    const perfil = await supabase.from("profiles").select("unidade_id").eq("id", user.id).single()
    if (perfil.error || !perfil.data?.unidade_id) throw new Error("Não foi possível identificar a unidade do usuário.")
    const id = perfil.data.unidade_id as string

    let unidade = await supabase.from("unidades").select("nome, contrato_siga_id").eq("id", id).single()
    if (unidade.error && faltaObjeto(unidade.error)) {
        unidade = await supabase.from("unidades").select("nome").eq("id", id).single() as typeof unidade
    }
    if (unidade.error) throw new Error(unidade.error.message)
    const nome = unidade.data?.nome ?? ""
    const contratoId = unidade.data?.contrato_siga_id

    if (contratoId) {
        const { data, error } = await supabase
            .from("contratos_siga")
            .select("id, cliente, modalidade, plano, inicio, paineis_em_uso, valor_mensal")
            .eq("id", contratoId)
            .eq("ativo", true)
            .maybeSingle()
        if (error && !faltaObjeto(error)) throw new Error(error.message)
        if (data) {
            const contrato = { ...data, valor_mensal: data.valor_mensal == null ? null : Number(data.valor_mensal) } as ContratoSiga
            return { id, nome, contrato, cadastrado: true }
        }
    }
    return { id, nome, contrato: contratoSimulado(nome), cadastrado: false }
}

export function contratoSimulado(cliente: string, modalidade: Modalidade = "combo", plano: Plano = "essencial"): ContratoSiga {
    return { id: null, cliente, modalidade, plano, inicio: null, paineis_em_uso: null, valor_mensal: null }
}

/** Senhas e envios de ASO dos `meses` meses que terminam em `ate` (inclusive). */
export async function carregarConsumoMensal(unidadeIds: string[], ate: Date, meses: number): Promise<ConsumoMes[]> {
    if (!unidadeIds.length) return []
    const inicios = Array.from({ length: meses }, (_, i) => startOfMonth(addMonths(ate, i - meses + 1)))
    const fimGeral = addMonths(inicios[inicios.length - 1], 1)

    const senhas = await Promise.all(
        inicios.map(async (inicio) => {
            const { count, error } = await supabase
                .from("atendimentos")
                .select("id", { count: "exact", head: true })
                .in("unidade_id", unidadeIds)
                .gte("created_at", inicio.toISOString())
                .lt("created_at", addMonths(inicio, 1).toISOString())
            if (error) throw new Error(error.message)
            return count ?? 0
        })
    )

    const envios: { acao: string; created_at: string }[] = []
    for (let de = 0; ; de += 1000) {
        const { data, error } = await supabase
            .from("pacientes_assinatura_logs")
            .select("acao, created_at")
            .in("unidade_id", unidadeIds)
            .in("acao", [...ACOES_ENVIO_ASO])
            .gte("created_at", inicios[0].toISOString())
            .lt("created_at", fimGeral.toISOString())
            .order("created_at")
            .range(de, de + 999)
        if (error) throw new Error(error.message)
        envios.push(...(data ?? []))
        if (!data || data.length < 1000) break
    }

    return inicios.map((inicio, i) => {
        const mes = format(inicio, "yyyy-MM")
        const asosPorAcao: Record<string, number> = {}
        for (const e of envios) {
            if (format(new Date(e.created_at), "yyyy-MM") !== mes) continue
            asosPorAcao[e.acao] = (asosPorAcao[e.acao] ?? 0) + 1
        }
        return { mes, senhas: senhas[i], asos: Object.values(asosPorAcao).reduce((t, n) => t + n, 0), asosPorAcao }
    })
}

/** Logins ativos hoje (o banco não guarda histórico de usuários). */
export async function carregarFotoAtual(unidadeIds: string[]): Promise<FotoAtual> {
    if (!unidadeIds.length) return { logins: 0, loginsEquipamento: 0, paineisLogins: 0, unidades: 0 }
    const { data, error } = await supabase.from("profiles").select("role").eq("ativo", true).in("unidade_id", unidadeIds)
    if (error) throw new Error(error.message)
    const perfis = data ?? []
    const equipamento = perfis.filter((p) => PAPEIS_EQUIPAMENTO.includes(p.role ?? ""))
    return {
        logins: perfis.length - equipamento.length,
        loginsEquipamento: equipamento.length,
        paineisLogins: equipamento.filter((p) => p.role === "painel").length,
        unidades: unidadeIds.length,
    }
}
