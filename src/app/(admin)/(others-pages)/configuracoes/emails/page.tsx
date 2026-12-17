"use client"

/**
 * Configurações > E-mails: modelos de texto, assinatura corporativa e servidor
 * SMTP da unidade. A senha do SMTP nunca volta para o navegador.
 */

import { useEffect, useState } from "react"
import { Loader2, Mail, Save } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { MODELOS_EMAIL, textoDoModelo, type Assinatura, type IdModelo, type ModelosSalvos } from "@/lib/modelos-email"
import { supabase } from "@/lib/supabase"
import { cn } from "@/lib/utils"
import { envioDoSegredo, segredoDoBanco, segredoPreenchido } from "../integracoes/CampoSegredo"
import { mensagemErroConfiguracao } from "../utils"
import { AbaAssinatura } from "./AbaAssinatura"
import { AbaModelos, modeloAlterado, type Textos } from "./AbaModelos"
import { AbaSmtp, SMTP_VAZIO, type Smtp } from "./AbaSmtp"

interface ConfigSalva extends ModelosSalvos {
    unidade_id: string
    smtp_host?: string | null
    smtp_porta?: number | null
    smtp_seguranca?: Smtp["seguranca"]
    smtp_usuario?: string | null
    smtp_senha_definida?: boolean
}

interface Formulario {
    unidadeId: string
    contatoAso: string | null
    textos: Textos
    assinatura: Assinatura
    smtp: Smtp
}

const ABAS = [
    { id: "modelos", nome: "Modelos" },
    { id: "assinatura", nome: "Assinatura" },
    { id: "smtp", nome: "Servidor de envio (SMTP)" },
] as const

function doBanco(c: ConfigSalva): Formulario {
    return {
        unidadeId: c.unidade_id,
        contatoAso: c.contato_aso ?? null,
        textos: Object.fromEntries(MODELOS_EMAIL.map((m) => [m.id, textoDoModelo(m.id, c)])) as Textos,
        assinatura: { texto: c.assinatura_texto ?? "", imagemUrl: c.assinatura_imagem_url ?? "" },
        smtp: c.smtp_host
            ? {
                host: c.smtp_host,
                porta: String(c.smtp_porta ?? ""),
                seguranca: c.smtp_seguranca ?? "ssl",
                usuario: c.smtp_usuario ?? "",
                senha: segredoDoBanco(!!c.smtp_senha_definida, null),
            }
            : SMTP_VAZIO,
    }
}

/** Primeiro problema que impede salvar; null = tudo certo. */
function erroNoFormulario({ textos, smtp }: Formulario, smtpSalvo: Smtp): string | null {
    const vazio = MODELOS_EMAIL.find((m) => !textos[m.id].assunto.trim() || !textos[m.id].mensagem.trim())
    if (vazio) return `Preencha o assunto e o texto de "${vazio.nome}".`

    const host = smtp.host.trim()
    const usuario = smtp.usuario.trim()
    if (!host) return usuario || smtp.senha.novo.trim() ? "Informe o servidor SMTP." : null
    if (/[\s/]/.test(host)) return "Servidor SMTP inválido: use só o nome, sem https://."
    const porta = Number(smtp.porta)
    if (porta < 1 || porta > 65535) return "Porta do SMTP inválida."
    if (!usuario || !segredoPreenchido(smtp.senha)) return "Informe o usuário e a senha do SMTP."
    const mudouConta = host !== smtpSalvo.host || usuario !== smtpSalvo.usuario
    if (mudouConta && !smtp.senha.novo.trim()) return "O servidor ou o usuário do SMTP mudou: informe a senha de novo."
    return null
}

export default function EmailsPage() {
    const [salvo, setSalvo] = useState<Formulario | null>(null)
    const [form, setForm] = useState<Formulario | null>(null)
    const [erro, setErro] = useState<string | null>(null)
    const [salvando, setSalvando] = useState(false)
    const [aba, setAba] = useState<(typeof ABAS)[number]["id"]>("modelos")

    async function carregar() {
        const { data, error } = await supabase.rpc("get_email_configuracao")
        if (error) {
            setErro(error.message)
            return
        }
        const lido = doBanco(data as ConfigSalva)
        setSalvo(lido)
        setForm(lido)
    }

    useEffect(() => {
        queueMicrotask(() => void carregar())
    }, [])

    if (erro) return <p role="alert" className="p-8 text-center text-sm text-red-600">Não foi possível carregar os e-mails: {erro}</p>
    if (!form || !salvo) {
        return (
            <div className="flex h-[60vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-emerald-500" aria-label="Carregando" />
            </div>
        )
    }

    const alterado = JSON.stringify(form) !== JSON.stringify(salvo)
    // Forma funcional: o envio da imagem termina depois, e o texto pode ter mudado.
    const mudar = (alteracao: (atual: Formulario) => Partial<Formulario>) => setForm((atual) => atual && { ...atual, ...alteracao(atual) })

    async function salvar() {
        if (!form || !salvo) return
        const problema = erroNoFormulario(form, salvo.smtp)
        if (problema) {
            toast.error(problema)
            return
        }

        setSalvando(true)
        try {
            const { error } = await supabase.rpc("salvar_email_configuracao", {
                p_config: {
                    // Modelo igual ao padrão não é gravado: acompanha o padrão do sistema.
                    modelos: Object.fromEntries(Object.entries(form.textos).filter(([id]) => modeloAlterado(id as IdModelo, form.textos))),
                    assinatura_texto: form.assinatura.texto,
                    assinatura_imagem_url: form.assinatura.imagemUrl,
                    smtp_host: form.smtp.host,
                    smtp_porta: form.smtp.porta,
                    smtp_seguranca: form.smtp.seguranca,
                    smtp_usuario: form.smtp.usuario,
                    smtp_senha: envioDoSegredo(form.smtp.senha).valor,
                },
            })
            if (error) throw new Error(error.message)
            toast.success("E-mails salvos!")
            await carregar()
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error))
        } finally {
            setSalvando(false)
        }
    }

    return (
        <div className="mt-2 min-h-fit rounded-xl bg-gray-500/20 p-2">
            <div className="mx-auto w-full space-y-5">
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-600 bg-gray-900 p-2 shadow-2xl">
                    <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-emerald-500/20 p-3">
                            <Mail className="h-5 w-5 text-emerald-400" />
                        </div>
                        <h1 className="text-xl font-black uppercase tracking-tight text-white md:text-2xl">E-mails</h1>
                    </div>
                    <Button onClick={salvar} disabled={salvando || !alterado} className="h-10 bg-emerald-600 px-5 text-xs font-black uppercase tracking-widest text-white hover:bg-emerald-700">
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar
                    </Button>
                </div>

                <Card className="overflow-hidden border border-gray-300 bg-white py-0 shadow-sm dark:border-gray-600 dark:bg-gray-900">
                    <CardContent className="p-0">
                        <div className="flex gap-6 overflow-x-auto border-b border-gray-300 px-4 text-sm dark:border-gray-700">
                            {ABAS.map((a) => (
                                <button
                                    key={a.id}
                                    type="button"
                                    aria-pressed={aba === a.id}
                                    onClick={() => setAba(a.id)}
                                    className={cn(
                                        "shrink-0 border-b-2 py-3",
                                        aba === a.id
                                            ? "border-blue-600 font-semibold text-gray-900 dark:text-white"
                                            : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                                    )}
                                >
                                    {a.nome}
                                </button>
                            ))}
                        </div>
                        {aba === "modelos" && (
                            <AbaModelos
                                textos={form.textos}
                                onAlterar={(id, texto) => mudar((f) => ({ textos: { ...f.textos, [id]: texto } }))}
                                salvos={{ assinatura_texto: form.assinatura.texto, assinatura_imagem_url: form.assinatura.imagemUrl, contato_aso: form.contatoAso }}
                            />
                        )}
                        {aba === "assinatura" && (
                            <AbaAssinatura assinatura={form.assinatura} onAlterar={(a) => mudar((f) => ({ assinatura: { ...f.assinatura, ...a } }))} unidadeId={form.unidadeId} />
                        )}
                        {aba === "smtp" && <AbaSmtp smtp={form.smtp} onAlterar={(s) => mudar((f) => ({ smtp: { ...f.smtp, ...s } }))} />}
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
