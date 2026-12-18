"use client"

/**
 * "Enviar faltas por e-mail": faltas dos filtros atuais, por empresa, com os
 * contatos do SOC e texto editável. Envia a uma, várias ou todas as empresas, em
 * sequência (o SOC não aceita consultas em paralelo). Ver docs/agendamentos.md.
 */

import { useEffect, useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertTriangle, Download, Loader2, Mail, RotateCcw, Send, X } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { PreviaEmail } from "@/components/emails/PreviaEmail"
import { emailValido, MAX_DESTINATARIOS, periodoBr, separarEmails, valoresFaltas } from "@/lib/faltas-email"
import { baixarExcelFaltas } from "@/lib/faltas-excel"
import { lerModelosEmail } from "@/lib/ler-modelos-email"
import { assinaturaDoModelo, emailEmHtml, MAX_ASSUNTO, MAX_MENSAGEM, MODELOS_EMAIL, textoDoModelo, trocarVariaveis, type TextoEmail } from "@/lib/modelos-email"
import type { LinhaRelatorio } from "@/lib/relatorio-agendamentos"
import { supabase } from "@/lib/supabase"
import { cn } from "@/lib/utils"

const VARIAVEIS = MODELOS_EMAIL.find((m) => m.id === "faltas")!.variaveis.map((v) => v.chave).join(", ")

const ROTULO = "text-xs font-semibold text-gray-700 dark:text-gray-300"
const CAMPO = "rounded-md border-gray-300 bg-white text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
const ALERTA = "flex items-start gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
const CAIXA = "border-gray-400 bg-white dark:border-gray-500 dark:bg-gray-800"

interface Props {
    /** Linhas com os filtros da tela aplicados. */
    linhas: LinhaRelatorio[]
    inicio: string
    fim: string
    unidadeId: string
    desabilitado: boolean
}

interface EmpresaComFaltas {
    codigo: string
    nome: string
    faltas: LinhaRelatorio[]
}

interface Envio {
    created_at: string
    agendamento_ids: string[]
    situacao: "enviando" | "enviado" | "sem_confirmacao"
}

interface Contato {
    /** Endereços em edição, separados por vírgula. */
    texto: string
    erro: string | null
}

interface Resultado {
    situacao: "enviando" | "enviado" | "sem_confirmacao" | "erro"
    erro?: string
}

class ErroApi extends Error {
    /** daRota: a própria rota respondeu; falso = erro do gateway, sem resposta dela. */
    constructor(mensagem: string, readonly status: number, readonly daRota: boolean) {
        super(mensagem)
    }
}

async function chamar<T>(corpo: Record<string, unknown>): Promise<T> {
    const resposta = await fetch("/api/faltas-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
    })
    const dados = await resposta.json().catch(() => null)
    if (!resposta.ok) throw new ErroApi(dados?.error ?? "Não foi possível concluir.", resposta.status, !!dados?.error)
    return dados as T
}

/** Falta de configuração ou de permissão: repetir para as outras empresas daria o mesmo erro. */
const erroGeral = (e: unknown): e is ErroApi => e instanceof ErroApi && [401, 403, 404, 422, 503].includes(e.status)
const mensagemDe = (e: unknown) => (e instanceof ErroApi ? e.message : "Sem conexão com o servidor.")

function emailsDoTexto(texto: string) {
    const emails = separarEmails(texto)
    return { emails, validos: emails.length > 0 && emails.length <= MAX_DESTINATARIOS && emails.every(emailValido) }
}

export function EnviarFaltas(props: Props) {
    const [aberto, setAberto] = useState(false)
    const [ocupado, setOcupado] = useState(false)
    const { quantidade, empresas } = useMemo(() => {
        const faltas = props.linhas.filter((l) => l.situacao === "falta")
        return { quantidade: faltas.length, empresas: new Set(faltas.map((l) => l.codigoEmpresa)).size }
    }, [props.linhas])

    return (
        <>
            <Button
                onClick={() => setAberto(true)}
                disabled={props.desabilitado || quantidade === 0}
                title={quantidade === 0 ? "Nenhuma falta nos filtros atuais" : undefined}
                className="bg-amber-600 text-white hover:bg-amber-700"
            >
                <Mail className="mr-2 h-4 w-4" /> Enviar faltas por e-mail
            </Button>
            <Dialog open={aberto} onOpenChange={(v) => !ocupado && setAberto(v)}>
                <DialogContent showCloseButton={false} className="flex max-h-[92vh] flex-col gap-0 overflow-hidden p-0 rounded-lg bg-white shadow-2xl sm:max-w-6xl dark:bg-gray-900">
                    <DialogHeader className="flex-row items-center justify-between gap-4 border-b border-gray-300 py-2 pl-4 pr-2 dark:border-gray-700">
                        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                            <DialogTitle className="text-base font-semibold text-gray-900 dark:text-white">Enviar faltas por e-mail</DialogTitle>
                            <DialogDescription className="text-xs text-gray-600 dark:text-gray-400">
                                {periodoBr(props.inicio, props.fim)}, {quantidade} falta{quantidade === 1 ? "" : "s"} em {empresas} empresa{empresas === 1 ? "" : "s"}
                            </DialogDescription>
                        </div>
                        <DialogClose asChild>
                            <Button variant="ghost" size="icon-sm" aria-label="Fechar" disabled={ocupado}><X /></Button>
                        </DialogClose>
                    </DialogHeader>
                    {aberto && <Conteudo {...props} onOcupado={setOcupado} />}
                </DialogContent>
            </Dialog>
        </>
    )
}

function Conteudo({ linhas, inicio, fim, unidadeId, onOcupado }: Props & { onOcupado: (v: boolean) => void }) {
    const queryClient = useQueryClient()
    // A lista é a do momento em que a janela abriu.
    const [empresas] = useState<EmpresaComFaltas[]>(() => {
        const mapa = new Map<string, EmpresaComFaltas>()
        for (const l of linhas) {
            if (l.situacao !== "falta") continue
            const empresa = mapa.get(l.codigoEmpresa) ?? { codigo: l.codigoEmpresa, nome: l.empresa, faltas: [] }
            empresa.faltas.push(l)
            mapa.set(l.codigoEmpresa, empresa)
        }
        return [...mapa.values()].sort((a, b) => b.faltas.length - a.faltas.length || a.nome.localeCompare(b.nome, "pt-BR"))
    })

    const [contatos, setContatos] = useState<Record<string, Contato>>({})
    const [falhaGeral, setFalhaGeral] = useState<string | null>(null)
    const [tentativa, setTentativa] = useState(0)
    const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set())
    const [resultados, setResultados] = useState<Record<string, Resultado>>({})
    /** Texto mudado só para este envio; null = o modelo de Configurações > E-mails. */
    const [editado, setEditado] = useState<TextoEmail | null>(null)
    const [codigoPrevia, setCodigoPrevia] = useState(empresas[0]?.codigo)
    const [verPrevia, setVerPrevia] = useState(false)
    const [enviando, setEnviando] = useState(false)
    const buscados = useRef(new Set<string>())

    const modelos = useQuery({ queryKey: ["modelos-email", unidadeId], queryFn: () => lerModelosEmail(supabase), staleTime: 0 })
    const { assunto, mensagem } = editado ?? textoDoModelo("faltas", modelos.data)

    const chaveHistorico = ["faltas-emails", unidadeId, inicio, fim]
    const historico = useQuery({
        queryKey: chaveHistorico,
        queryFn: async () => {
            const { data, error } = await supabase
                .from("agendamentos_faltas_emails")
                .select("created_at, agendamento_ids, situacao")
                .eq("unidade_id", unidadeId)
                .neq("situacao", "erro")
                .lte("periodo_inicio", fim)
                .gte("periodo_fim", inicio)
                .order("created_at", { ascending: false })
                .limit(1000)
            if (error) throw error
            return data as Envio[]
        },
        staleTime: 0,
    })

    /** Por empresa: quantas das faltas já foram comunicadas, quando e se houve confirmação. */
    const jaEnviadas = useMemo(() => {
        const porFalta = new Map<string, Envio>()
        // Do mais novo para o mais antigo: fica o envio mais recente de cada falta.
        for (const envio of historico.data ?? []) for (const id of envio.agendamento_ids) if (!porFalta.has(id)) porFalta.set(id, envio)
        return new Map(empresas.flatMap((e) => {
            const envios = e.faltas.flatMap((f) => porFalta.get(f.id) ?? [])
            if (!envios.length) return []
            const ultimo = envios.reduce((a, b) => (a.created_at > b.created_at ? a : b))
            return [[e.codigo, { quantidade: envios.length, data: new Date(ultimo.created_at).toLocaleDateString("pt-BR"), confirmado: ultimo.situacao === "enviado" }] as const]
        }))
    }, [historico.data, empresas])

    // Contatos no SOC, uma empresa por vez; fechar a janela interrompe.
    useEffect(() => {
        let cancelado = false
        const buscar = async () => {
            for (const { codigo } of empresas) {
                if (cancelado) return
                if (buscados.current.has(codigo)) continue
                let contato: Contato
                try {
                    const { destinatarios } = await chamar<{ destinatarios: string[] }>({ acao: "destinatarios", codigoEmpresa: codigo })
                    contato = { texto: (destinatarios ?? []).join(", "), erro: null }
                } catch (e) {
                    if (cancelado) return
                    if (erroGeral(e)) {
                        setFalhaGeral(e.message)
                        return
                    }
                    contato = { texto: "", erro: mensagemDe(e) }
                }
                if (cancelado) return
                buscados.current.add(codigo)
                // O que o usuário já digitou não é trocado.
                setContatos((atual) => (atual[codigo]?.texto ? atual : { ...atual, [codigo]: contato }))
            }
        }
        void buscar()
        return () => { cancelado = true }
    }, [empresas, tentativa])

    const tentarDeNovo = () => {
        for (const [codigo, c] of Object.entries(contatos)) if (c.erro) buscados.current.delete(codigo)
        setFalhaGeral(null)
        setTentativa((t) => t + 1)
    }

    const valida = (codigo: string) => emailsDoTexto(contatos[codigo]?.texto ?? "").validos
    const concluida = (codigo: string) => ["enviado", "sem_confirmacao"].includes(resultados[codigo]?.situacao ?? "")
    const escolhidas = empresas.filter((e) => selecionadas.has(e.codigo) && valida(e.codigo) && !concluida(e.codigo))
    /** "Todas" deixa de fora quem já recebeu: reenviar é escolha de cada linha. */
    const paraTodas = empresas.filter((e) => valida(e.codigo) && !concluida(e.codigo) && !jaEnviadas.has(e.codigo))
    const todasMarcadas = paraTodas.length > 0 && paraTodas.every((e) => selecionadas.has(e.codigo))
    const consultadas = empresas.filter((e) => contatos[e.codigo]).length
    const comErro = Object.values(contatos).some((c) => c.erro)

    const marcar = (codigos: string[], marcada: boolean) => setSelecionadas((atual) => {
        const nova = new Set(atual)
        for (const c of codigos) if (marcada) nova.add(c); else nova.delete(c)
        return nova
    })

    const previa = empresas.find((e) => e.codigo === codigoPrevia) ?? empresas[0]
    const valores = previa && valoresFaltas({ empresa: previa.nome, quantidade: previa.faltas.length, inicio, fim })

    const enviar = async () => {
        if (!assunto.trim() || !mensagem.trim()) {
            toast.warning("Preencha o assunto e a mensagem.")
            return
        }
        const lista = escolhidas
        const repetidas = lista.filter((e) => jaEnviadas.has(e.codigo)).length
        const aviso = repetidas ? `\n\nAtenção: ${repetidas} já recebeu ou pode ter recebido e-mail de faltas deste período.` : ""
        if (!confirm(`Enviar o relatório de faltas para ${lista.length} empresa${lista.length === 1 ? "" : "s"}? O envio não pode ser desfeito.${aviso}`)) return

        setEnviando(true)
        onOcupado(true)
        let enviados = 0
        let falhas = 0
        let semConfirmacao = 0
        for (const e of lista) {
            setResultados((atual) => ({ ...atual, [e.codigo]: { situacao: "enviando" } }))
            let resultado: Resultado
            let parar = false
            try {
                resultado = await chamar<{ situacao: "enviado" | "sem_confirmacao" }>({
                    acao: "enviar",
                    codigoEmpresa: e.codigo,
                    inicio,
                    fim,
                    agendamentos: e.faltas.map((f) => f.id),
                    destinatarios: emailsDoTexto(contatos[e.codigo].texto).emails,
                    assunto,
                    mensagem,
                })
            } catch (erro) {
                // Sem resposta da rota, ou erro de gateway, não dá para saber se o e-mail saiu.
                const incerto = !(erro instanceof ErroApi) || !erro.daRota
                resultado = incerto ? { situacao: "sem_confirmacao" } : { situacao: "erro", erro: mensagemDe(erro) }
                parar = erroGeral(erro)
            }
            setResultados((atual) => ({ ...atual, [e.codigo]: resultado }))
            if (resultado.situacao === "enviado") enviados++
            else if (resultado.situacao === "sem_confirmacao") semConfirmacao++
            else falhas++
            if (parar) break
        }
        setEnviando(false)
        onOcupado(false)
        void queryClient.invalidateQueries({ queryKey: chaveHistorico })
        if (enviados) toast.success(`${enviados} e-mail${enviados === 1 ? "" : "s"} enviado${enviados === 1 ? "" : "s"}.`)
        if (semConfirmacao) toast.warning(`${semConfirmacao} envio${semConfirmacao === 1 ? "" : "s"} sem confirmação: confira antes de reenviar.`)
        if (falhas) toast.error(`${falhas} envio${falhas === 1 ? "" : "s"} com erro. Veja o motivo na lista.`)
    }

    return (
        <>
            <div className="grid min-h-0 flex-1 overflow-y-auto bg-white lg:grid-cols-[8fr_5fr] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden dark:bg-gray-900">
                {/* EMPRESAS */}
                <div className="flex min-w-0 flex-col lg:min-h-0">
                    {falhaGeral && <p role="alert" className={ALERTA}><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {falhaGeral}</p>}
                    {historico.error && (
                        <p role="alert" className={ALERTA}>
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Não foi possível ler o histórico de envios. Não dá para saber quem já recebeu.
                        </p>
                    )}
                    <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-gray-300 px-4 py-1.5 text-sm dark:border-gray-700">
                        <label className="flex cursor-pointer items-center gap-3">
                            <Checkbox
                                className={CAIXA}
                                checked={todasMarcadas}
                                disabled={enviando || paraTodas.length === 0}
                                onCheckedChange={(v) => marcar(paraTodas.map((e) => e.codigo), v === true)}
                            />
                            Todas com e-mail e ainda não comunicadas ({paraTodas.length})
                        </label>
                        <div className="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-400">
                            {consultadas < empresas.length && !falhaGeral && (
                                <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Contatos no SOC: {consultadas} de {empresas.length}</span>
                            )}
                            {(falhaGeral || comErro) && (
                                <Button size="sm" variant="ghost" disabled={enviando} onClick={tentarDeNovo}><RotateCcw className="h-3 w-3" /> Buscar de novo</Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => baixarExcelFaltas(empresas.flatMap((e) => e.faltas), inicio, fim)}>
                                <Download className="h-3 w-3" /> Baixar todas
                            </Button>
                        </div>
                    </div>

                    <ul className="divide-y divide-gray-200 lg:min-h-0 lg:overflow-y-auto dark:divide-gray-800">
                        {empresas.map((e) => {
                            const contato = contatos[e.codigo]
                            const enviada = jaEnviadas.get(e.codigo)
                            const ok = valida(e.codigo)
                            const marcada = selecionadas.has(e.codigo) && ok
                            return (
                                <li key={e.codigo} className={cn("flex items-start gap-3 px-4 py-2", marcada && "bg-blue-50 dark:bg-blue-950/40")}>
                                    <Checkbox
                                        className={cn(CAIXA, "mt-2")}
                                        aria-label={`Selecionar ${e.nome}`}
                                        checked={marcada}
                                        disabled={enviando || !ok || concluida(e.codigo)}
                                        onCheckedChange={(v) => marcar([e.codigo], v === true)}
                                    />
                                    <div className="grid min-w-0 flex-1 gap-x-4 gap-y-1 sm:grid-cols-2">
                                        <div className="min-w-0">
                                            <button type="button" onClick={() => { setCodigoPrevia(e.codigo); setVerPrevia(true) }} title="Ver a prévia do e-mail desta empresa" className="block w-full break-words text-left text-sm font-medium text-gray-900 hover:underline dark:text-white">
                                                {e.nome}
                                            </button>
                                            <p className="text-xs text-gray-600 dark:text-gray-400">
                                                {e.codigo} · <span className="font-semibold text-red-600 dark:text-red-400">{e.faltas.length} falta{e.faltas.length === 1 ? "" : "s"}</span>
                                            </p>
                                        </div>
                                        <div className="min-w-0 space-y-1">
                                            <Input
                                                aria-label={`E-mails de ${e.nome}`}
                                                title={contato?.texto || undefined}
                                                value={contato?.texto ?? ""}
                                                disabled={enviando || concluida(e.codigo)}
                                                onChange={(ev) => setContatos((atual) => ({ ...atual, [e.codigo]: { texto: ev.target.value, erro: null } }))}
                                                placeholder={contato || falhaGeral ? "Sem e-mail no SOC: digite aqui" : "Buscando no SOC..."}
                                                className={cn(CAMPO, "h-8")}
                                            />
                                            {contato?.erro && <p className="text-xs text-red-600 dark:text-red-400">{contato.erro}</p>}
                                            {contato?.texto && !ok && <p className="text-xs text-red-600 dark:text-red-400">Confira os e-mails: separe por vírgula, até {MAX_DESTINATARIOS}.</p>}
                                            {enviada && !resultados[e.codigo] && (
                                                <p className="text-xs text-amber-700 dark:text-amber-400">
                                                    {enviada.quantidade} de {e.faltas.length} já em e-mail de {enviada.data}{!enviada.confirmado && " (sem confirmação de envio)"}
                                                </p>
                                            )}
                                            <Situacao resultado={resultados[e.codigo]} />
                                        </div>
                                    </div>
                                    <Button size="icon-sm" variant="ghost" aria-label={`Baixar as faltas de ${e.nome}`} title="Baixar o Excel desta empresa" onClick={() => baixarExcelFaltas(e.faltas, inicio, fim, e.codigo)}>
                                        <Download className="h-4 w-4" />
                                    </Button>
                                </li>
                            )
                        })}
                    </ul>
                </div>

                {/* MENSAGEM */}
                <div className="flex min-w-0 flex-col border-t border-gray-300 lg:min-h-0 lg:border-l lg:border-t-0 dark:border-gray-700">
                    {modelos.error && (
                        <p role="alert" className={ALERTA}>
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Não foi possível ler o modelo e a assinatura. Feche e abra de novo.
                        </p>
                    )}
                    <div className="flex min-h-11 items-end gap-5 border-b border-gray-300 px-4 text-sm dark:border-gray-700">
                        {[{ nome: "Mensagem", previa: false }, { nome: "Prévia", previa: true }].map((aba) => (
                            <button
                                key={aba.nome}
                                type="button"
                                aria-pressed={verPrevia === aba.previa}
                                onClick={() => setVerPrevia(aba.previa)}
                                className={cn(
                                    "-mb-px border-b-2 pb-2",
                                    verPrevia === aba.previa
                                        ? "border-blue-600 font-semibold text-gray-900 dark:text-white"
                                        : "border-transparent text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
                                )}
                            >
                                {aba.nome}
                            </button>
                        ))}
                    </div>
                    {verPrevia && valores ? (
                        <div className="flex flex-1 flex-col text-sm text-gray-900 lg:min-h-0 dark:text-gray-100">
                            <div className="space-y-1 border-b border-gray-200 px-4 py-3 dark:border-gray-700">
                                <p className="text-xs text-gray-600 dark:text-gray-400">Para {previa.nome}. Clique no nome de outra empresa para trocar.</p>
                                <p className="font-semibold">{trocarVariaveis(assunto, valores)}</p>
                            </div>
                            <PreviaEmail html={emailEmHtml(trocarVariaveis(mensagem, valores), assinaturaDoModelo("faltas", modelos.data))} className="min-h-96 flex-1" />
                        </div>
                    ) : (
                        <div className="space-y-3 p-4 lg:min-h-0 lg:overflow-y-auto">
                            <label className="block space-y-1">
                                <span className={ROTULO}>Assunto</span>
                                <Input value={assunto} maxLength={MAX_ASSUNTO} disabled={enviando || modelos.isLoading} onChange={(e) => setEditado({ assunto: e.target.value, mensagem })} className={cn(CAMPO, "h-9")} />
                            </label>
                            <label className="block space-y-1">
                                <span className={ROTULO}>Texto</span>
                                <Textarea value={mensagem} maxLength={MAX_MENSAGEM} disabled={enviando || modelos.isLoading} onChange={(e) => setEditado({ assunto, mensagem: e.target.value })} className={cn(CAMPO, "min-h-72 leading-relaxed")} />
                            </label>
                            <div className="flex items-start justify-between gap-3 text-xs text-gray-600 dark:text-gray-400">
                                <span>{VARIAVEIS} são trocados pelos dados de cada empresa.</span>
                                {editado && <button type="button" disabled={enviando} onClick={() => setEditado(null)} className="shrink-0 text-blue-700 hover:underline disabled:opacity-50 dark:text-blue-400">Desfazer alterações</button>}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-300 bg-white px-4 py-2.5 dark:border-gray-700 dark:bg-gray-900">
                <span className="text-sm text-gray-600 dark:text-gray-400">
                    {enviando ? "Enviando. Não feche esta página." : escolhidas.length ? `${escolhidas.length} de ${empresas.length} selecionada${escolhidas.length === 1 ? "" : "s"}` : "Nenhuma empresa selecionada"}
                </span>
                <Button onClick={enviar} disabled={enviando || escolhidas.length === 0 || !modelos.isSuccess} className="h-9 rounded-md bg-blue-600 px-4 text-white hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-600 disabled:opacity-100 dark:disabled:bg-gray-700 dark:disabled:text-gray-300">
                    {enviando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
                    Enviar{escolhidas.length > 0 && ` (${escolhidas.length})`}
                </Button>
            </div>
        </>
    )
}

function Situacao({ resultado }: { resultado?: Resultado }) {
    if (!resultado) return null
    if (resultado.situacao === "enviando") return <p className="flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400"><Loader2 className="h-3 w-3 animate-spin" /> Enviando</p>
    if (resultado.situacao === "enviado") return <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Enviado</p>
    if (resultado.situacao === "sem_confirmacao") return <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Sem confirmação: confira antes de reenviar</p>
    return <p className="text-xs font-semibold text-red-600 dark:text-red-400">{resultado.erro}</p>
}
