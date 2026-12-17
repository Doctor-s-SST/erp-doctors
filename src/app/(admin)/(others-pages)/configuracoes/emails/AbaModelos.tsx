"use client"

import { useState } from "react"

import { PreviaEmail } from "@/components/emails/PreviaEmail"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
    assinaturaDoModelo,
    emailEmHtml,
    MAX_ASSUNTO,
    MAX_MENSAGEM,
    MODELOS_EMAIL,
    trocarVariaveis,
    type IdModelo,
    type ModelosSalvos,
    type TextoEmail,
} from "@/lib/modelos-email"
import { cn } from "@/lib/utils"

export const ROTULO_CAMPO = "text-xs font-semibold text-gray-700 dark:text-gray-300"

export type Textos = Record<IdModelo, TextoEmail>

export function modeloAlterado(id: IdModelo, textos: Textos): boolean {
    const padrao = MODELOS_EMAIL.find((m) => m.id === id)!
    return textos[id].assunto.trim() !== padrao.assunto || textos[id].mensagem.trim() !== padrao.mensagem
}

export function AbaModelos({ textos, onAlterar, salvos }: {
    textos: Textos
    onAlterar: (id: IdModelo, texto: TextoEmail) => void
    /** Assinatura e contato atuais da tela, para a prévia. */
    salvos: ModelosSalvos
}) {
    const [id, setId] = useState<IdModelo>("faltas")
    const modelo = MODELOS_EMAIL.find((m) => m.id === id)!
    const texto = textos[id]
    const contato = salvos.contato_aso?.trim()
    const exemplos = Object.fromEntries(modelo.variaveis.map((v) => [v.chave, v.chave === "{contato}" && contato ? contato : v.exemplo]))
    const semContato = !contato && (texto.assunto + texto.mensagem).includes("{contato}")

    return (
        <div className="grid lg:grid-cols-[13rem_1fr_1fr]">
            <nav aria-label="Modelos" className="flex overflow-x-auto border-b border-gray-200 lg:flex-col lg:border-b-0 lg:border-r dark:border-gray-700">
                {MODELOS_EMAIL.map((m) => (
                    <button
                        key={m.id}
                        type="button"
                        aria-pressed={m.id === id}
                        onClick={() => setId(m.id)}
                        className={cn(
                            "shrink-0 px-4 py-3 text-left text-sm",
                            m.id === id
                                ? "bg-blue-50 font-semibold text-gray-900 dark:bg-blue-950/40 dark:text-white"
                                : "text-gray-600 hover:bg-gray-50 dark:text-gray-400 dark:hover:bg-gray-800"
                        )}
                    >
                        {m.nome}
                        <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{modeloAlterado(m.id, textos) ? "Personalizado" : "Padrão"}</span>
                    </button>
                ))}
            </nav>

            <div className="min-w-0 space-y-4 p-4">
                <p className="text-sm text-gray-600 dark:text-gray-400">{modelo.descricao}</p>
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Assunto</span>
                    <Input value={texto.assunto} maxLength={MAX_ASSUNTO} onChange={(e) => onAlterar(id, { ...texto, assunto: e.target.value })} className="h-10" />
                </label>
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Texto</span>
                    <Textarea value={texto.mensagem} maxLength={MAX_MENSAGEM} onChange={(e) => onAlterar(id, { ...texto, mensagem: e.target.value })} className="min-h-80 leading-relaxed" />
                </label>
                {modeloAlterado(id, textos) && (
                    <button type="button" onClick={() => onAlterar(id, { assunto: modelo.assunto, mensagem: modelo.mensagem })} className="text-sm text-blue-700 hover:underline dark:text-blue-400">
                        Voltar ao texto padrão
                    </button>
                )}
                <dl className="space-y-1 text-xs text-gray-600 dark:text-gray-400">
                    {[...modelo.variaveis, { chave: "**texto**", descricao: "negrito" }].map((v) => (
                        <div key={v.chave} className="flex gap-2">
                            <dt className="font-mono text-gray-900 dark:text-gray-200">{v.chave}</dt>
                            <dd>{v.descricao}</dd>
                        </div>
                    ))}
                </dl>
                {semContato && (
                    <p className="text-xs text-red-600 dark:text-red-400">
                        Falta o &quot;E-mail para contato&quot; da Gestão de ASO, em Integrações. Sem ele, este modelo não é usado.
                    </p>
                )}
            </div>

            <div className="flex min-w-0 flex-col border-t border-gray-200 lg:border-l lg:border-t-0 dark:border-gray-700">
                <p className="border-b border-gray-200 px-4 py-3 text-sm dark:border-gray-700">
                    <span className="text-gray-500 dark:text-gray-400">Prévia: </span>
                    <span className="font-semibold text-gray-900 dark:text-white">{trocarVariaveis(texto.assunto, exemplos)}</span>
                </p>
                <PreviaEmail html={emailEmHtml(trocarVariaveis(texto.mensagem, exemplos), assinaturaDoModelo(id, salvos))} className="min-h-112 flex-1" />
            </div>
        </div>
    )
}
