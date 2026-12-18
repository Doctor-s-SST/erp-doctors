"use client"

import { Input } from "@/components/ui/input"
import { CampoSegredo, segredoDoBanco, type Segredo } from "../integracoes/CampoSegredo"
import { ROTULO_CAMPO } from "./AbaModelos"

export interface Smtp {
    host: string
    porta: string
    seguranca: "ssl" | "starttls"
    usuario: string
    senha: Segredo
}

const PORTA_PADRAO = { ssl: "465", starttls: "587" }

export const SMTP_VAZIO: Smtp = { host: "", porta: PORTA_PADRAO.ssl, seguranca: "ssl", usuario: "", senha: segredoDoBanco(false, null) }

/** Só cadastro: os fluxos do n8n enviam com a credencial SMTP deles. */
export function AbaSmtp({ smtp, onAlterar }: { smtp: Smtp; onAlterar: (alteracao: Partial<Smtp>) => void }) {
    return (
        <div className="max-w-3xl space-y-6 p-4">
            <p className="text-sm text-gray-600 dark:text-gray-400">
                Cadastro para uso futuro. Por enquanto, todos os e-mails continuam saindo pela conta configurada no n8n.
            </p>
            <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Servidor</span>
                    <Input value={smtp.host} onChange={(e) => onAlterar({ host: e.target.value })} placeholder="smtp.empresa.com.br" className="h-10" />
                </label>
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Segurança</span>
                    <select
                        value={smtp.seguranca}
                        onChange={(e) => {
                            const seguranca = e.target.value as Smtp["seguranca"]
                            onAlterar({ seguranca, porta: PORTA_PADRAO[seguranca] })
                        }}
                        className="h-10 w-full rounded-lg border border-input bg-white px-2.5 text-sm dark:bg-gray-800"
                    >
                        <option value="ssl">SSL/TLS</option>
                        <option value="starttls">STARTTLS</option>
                    </select>
                </label>
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Porta</span>
                    <Input value={smtp.porta} inputMode="numeric" onChange={(e) => onAlterar({ porta: e.target.value.replace(/\D/g, "") })} className="h-10" />
                </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1">
                    <span className={ROTULO_CAMPO}>Usuário</span>
                    <Input value={smtp.usuario} onChange={(e) => onAlterar({ usuario: e.target.value })} placeholder="envio@empresa.com.br" autoComplete="off" className="h-10" />
                </label>
                <div className="space-y-1">
                    <span className={ROTULO_CAMPO}>Senha</span>
                    <CampoSegredo valor={smtp.senha} onChange={(senha) => onAlterar({ senha })} placeholder="senha da conta" altura="h-10" />
                </div>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400">
                Gmail e Microsoft 365 podem exigir senha de aplicativo.
            </p>
            {(smtp.host || smtp.usuario) && (
                <button type="button" onClick={() => onAlterar(SMTP_VAZIO)} className="text-sm text-red-600 hover:underline dark:text-red-400">
                    Remover servidor
                </button>
            )}
        </div>
    )
}
