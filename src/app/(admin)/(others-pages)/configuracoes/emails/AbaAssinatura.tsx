"use client"

import { useRef, useState } from "react"
import { Loader2, Upload } from "lucide-react"
import { toast } from "sonner"

import { PreviaEmail } from "@/components/emails/PreviaEmail"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { emailEmHtml, MAX_ASSINATURA, type Assinatura } from "@/lib/modelos-email"
import { supabase } from "@/lib/supabase"
import { mensagemErroConfiguracao } from "../utils"
import { ROTULO_CAMPO } from "./AbaModelos"

// SVG fica de fora: Gmail e Outlook não mostram.
const EXTENSAO: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif" }
const TAMANHO_MAXIMO = 1024 * 1024

export function AbaAssinatura({ assinatura, onAlterar, unidadeId }: {
    assinatura: Assinatura
    onAlterar: (alteracao: Partial<Assinatura>) => void
    unidadeId: string
}) {
    const [enviando, setEnviando] = useState(false)
    const arquivo = useRef<HTMLInputElement>(null)

    async function enviarImagem(imagem: File | undefined) {
        if (!imagem) return
        const extensao = EXTENSAO[imagem.type]
        if (!extensao) {
            toast.error("Use uma imagem PNG, JPG ou GIF.")
            return
        }
        if (imagem.size > TAMANHO_MAXIMO) {
            toast.error("A imagem deve ter até 1 MB.")
            return
        }

        setEnviando(true)
        try {
            // Nome novo a cada envio: e-mails já enviados continuam mostrando a imagem antiga.
            const caminho = `${unidadeId}/assinatura-email-${Date.now()}.${extensao}`
            const { error } = await supabase.storage.from("logos").upload(caminho, imagem)
            if (error) throw error
            onAlterar({ imagemUrl: supabase.storage.from("logos").getPublicUrl(caminho).data.publicUrl })
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error))
        } finally {
            setEnviando(false)
        }
    }

    return (
        <div className="grid lg:grid-cols-2">
            <div className="min-w-0 space-y-4 p-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">Vai no fim de todos os e-mails. No ASO, substitui &quot;Departamento de ASO&quot;.</p>
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Texto</span>
                    <Textarea
                        value={assinatura.texto}
                        maxLength={MAX_ASSINATURA}
                        onChange={(e) => onAlterar({ texto: e.target.value })}
                        placeholder={"**Nome da empresa**\nTelefone\nhttps://site.com.br"}
                        className="min-h-40 leading-relaxed"
                    />
                </label>
                <p className="text-xs text-gray-600 dark:text-gray-400">**texto** fica em negrito. Sites (com https://) e e-mails viram links.</p>
                <div className="space-y-2">
                    <p className={ROTULO_CAMPO}>Imagem</p>
                    <div className="flex flex-wrap items-center gap-3">
                        <input
                            ref={arquivo}
                            type="file"
                            aria-label="Imagem da assinatura"
                            accept={Object.keys(EXTENSAO).join(",")}
                            className="hidden"
                            onChange={(e) => { void enviarImagem(e.target.files?.[0]); e.target.value = "" }}
                        />
                        <Button variant="outline" disabled={enviando} onClick={() => arquivo.current?.click()}>
                            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                            {assinatura.imagemUrl ? "Trocar imagem" : "Enviar imagem"}
                        </Button>
                        {assinatura.imagemUrl && (
                            <button type="button" onClick={() => onAlterar({ imagemUrl: "" })} className="text-sm text-red-600 hover:underline dark:text-red-400">Remover</button>
                        )}
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-400">PNG, JPG ou GIF, até 1 MB. Aparece com até 480 pixels de largura.</p>
                </div>
            </div>
            <div className="flex min-w-0 flex-col border-t border-gray-200 lg:border-l lg:border-t-0 dark:border-gray-700">
                <p className="border-b border-gray-200 px-4 py-3 text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">Prévia</p>
                <PreviaEmail html={emailEmHtml("Atenciosamente,", assinatura)} className="min-h-80 flex-1" />
            </div>
        </div>
    )
}
