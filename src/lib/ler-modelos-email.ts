import type { SupabaseClient } from "@supabase/supabase-js"
import type { ModelosSalvos } from "@/lib/modelos-email"

/** Modelos e assinatura da unidade; null = migração dos modelos ainda não rodou (valem os padrões). */
export async function lerModelosEmail(supabase: SupabaseClient): Promise<ModelosSalvos | null> {
    const { data, error } = await supabase.rpc("get_modelos_email")
    if (error?.code === "PGRST202") return null
    if (error) throw error
    return data as ModelosSalvos
}
