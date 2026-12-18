"use client"

/**
 * Consumo e financeiro do SIGA da unidade logada: quanto o contrato permite
 * consumir (franquias), quanto já foi usado e a previsão do mês, excedentes,
 * valor do mês, comparação entre planos e histórico de 6 meses.
 */

import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { format, getDaysInMonth, isSameMonth, parse } from "date-fns"
import { ptBR } from "date-fns/locale"
import { FileCheck2, Loader2, MonitorPlay, RefreshCcw, Ticket, Users, Wallet, type LucideIcon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
    calcularFatura,
    formatarReais,
    MODALIDADES,
    PLANOS,
    planoMaisBarato,
    projetarNoMes,
    type ContratoSiga,
    type Fatura,
    type ItemCobrado,
    type LinhaFatura,
    type Modalidade,
    type Plano,
    type TotaisConsumo,
} from "@/lib/contrato-siga"
import { carregarConsumoMensal, carregarFotoAtual, carregarUnidadeLogada, type ConsumoMes } from "@/lib/consumo-siga"
import { cn } from "@/lib/utils"

const MESES_HISTORICO = 6
const ROTULO_ACAO: Record<string, string> = { ENVIADO: "assinados", ENVIADO_DIRETO: "diretos", "REENVIAR-ASO": "reenvios" }

/** Itens da unidade. "Unidades" é do contrato inteiro e não aparece aqui. */
const ITENS: { item: ItemCobrado; nome: string; icone: LucideIcon; mensal: boolean; unidade: string }[] = [
    { item: "senhas", nome: "Senhas", icone: Ticket, mensal: true, unidade: "senhas" },
    { item: "asos", nome: "Envios de ASO", icone: FileCheck2, mensal: true, unidade: "envios" },
    { item: "logins", nome: "Usuários", icone: Users, mensal: false, unidade: "usuários" },
    { item: "paineis", nome: "Painéis", icone: MonitorPlay, mensal: false, unidade: "painéis" },
]

const nomeMes = (mes: string, curto = false) =>
    format(parse(mes, "yyyy-MM", new Date()), curto ? "MMM/yy" : "MMMM 'de' yyyy", { locale: ptBR })
const numero = (n: number) => n.toLocaleString("pt-BR")
const corUso = (uso: number) => (uso > 1 ? "#dc2626" : uso >= 0.8 ? "#d97706" : "#059669")

export default function ConsumoFinanceiroPage() {
    const hoje = new Date()
    const [mes, setMes] = useState(format(hoje, "yyyy-MM"))
    /** Simulação de plano/modalidade sobre o contrato (não grava). */
    const [simulacao, setSimulacao] = useState<{ modalidade?: Modalidade; plano?: Plano }>({})

    const unidadeQuery = useQuery({ queryKey: ["consumo-siga", "unidade"], queryFn: carregarUnidadeLogada, staleTime: 5 * 60_000 })
    const unidade = unidadeQuery.data ?? null
    const ids = useMemo(() => (unidade ? [unidade.id] : []), [unidade])

    const dataMes = parse(mes, "yyyy-MM", new Date())
    const consumoQuery = useQuery({
        queryKey: ["consumo-siga", "mensal", ids, mes],
        queryFn: () => carregarConsumoMensal(ids, dataMes, MESES_HISTORICO),
        enabled: ids.length > 0,
    })
    const fotoQuery = useQuery({ queryKey: ["consumo-siga", "foto", ids], queryFn: () => carregarFotoAtual(ids), enabled: ids.length > 0 })

    const meses = consumoQuery.data ?? []
    const foto = fotoQuery.data
    const atual = meses[meses.length - 1]
    const mesCorrente = isSameMonth(dataMes, hoje)
    const diasNoMes = getDaysInMonth(dataMes)
    const diasDecorridos = mesCorrente ? hoje.getDate() : diasNoMes

    const totaisDoMes = (m: ConsumoMes): TotaisConsumo => ({ logins: foto?.logins ?? 0, senhas: m.senhas, asos: m.asos, unidades: 1 })

    const base = unidade?.contrato
    const paineis = base?.paineis_em_uso ?? foto?.paineisLogins ?? null
    // Sem contrato cadastrado, a simulação começa no plano de menor custo para o consumo.
    const planoSugerido = atual && foto ? planoMaisBarato(simulacao.modalidade ?? base?.modalidade ?? "combo", totaisDoMes(atual), paineis) : null
    const contrato: ContratoSiga | null = base
        ? {
            ...base,
            modalidade: simulacao.modalidade ?? base.modalidade,
            plano: simulacao.plano ?? (unidade?.cadastrado ? base.plano : planoSugerido ?? "up"),
            paineis_em_uso: paineis,
        }
        : null
    const simulando = !!contrato && !!unidade?.cadastrado && (contrato.plano !== base?.plano || contrato.modalidade !== base?.modalidade)

    const fatura = contrato && atual && foto ? calcularFatura(contrato, totaisDoMes(atual)) : null
    const totaisPrevistos = atual
        ? { ...totaisDoMes(atual), senhas: projetarNoMes(atual.senhas, diasDecorridos, diasNoMes), asos: projetarNoMes(atual.asos, diasDecorridos, diasNoMes) }
        : null
    const previsao = contrato && totaisPrevistos && foto && mesCorrente ? calcularFatura(contrato, totaisPrevistos) : null

    const carregando = unidadeQuery.isLoading || consumoQuery.isLoading || fotoQuery.isLoading
    const erro = unidadeQuery.error ?? consumoQuery.error ?? fotoQuery.error

    return (
        <div className="min-h-screen rounded-xl bg-gray-500/20 p-2">
            <div className="mx-auto w-full space-y-4">
                <div className="flex flex-col gap-3 rounded-2xl border border-gray-700 bg-gray-900 p-3 shadow-xl md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-400">
                            <Wallet className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-xl font-black uppercase text-white">Consumo e financeiro</h1>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">
                                Contrato SIGA{unidade && ` · ${unidade.nome}`} · {nomeMes(mes)}
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="month"
                            aria-label="Mês"
                            value={mes}
                            max={format(hoje, "yyyy-MM")}
                            onChange={(e) => e.target.value && setMes(e.target.value)}
                            className="h-9 rounded-md border border-gray-600 bg-gray-800 px-2 text-sm text-white [color-scheme:dark]"
                        />
                        <button
                            type="button"
                            title="Atualizar"
                            onClick={() => void Promise.all([consumoQuery.refetch(), fotoQuery.refetch()])}
                            className="flex h-9 w-9 items-center justify-center rounded-md border border-gray-600 bg-gray-800 text-gray-300 hover:text-white"
                        >
                            <RefreshCcw className={cn("h-4 w-4", (consumoQuery.isFetching || fotoQuery.isFetching) && "animate-spin")} />
                        </button>
                    </div>
                </div>

                {erro ? (
                    <p role="alert" className="p-8 text-center text-sm text-red-600">Não foi possível carregar o consumo: {(erro as Error).message}</p>
                ) : carregando || !contrato || !fatura || !foto || !atual ? (
                    <div className="flex h-[50vh] items-center justify-center">
                        <Loader2 className="h-8 w-8 animate-spin text-emerald-500" aria-label="Carregando" />
                    </div>
                ) : (
                    <>
                        <Contrato
                            contrato={contrato}
                            cadastrado={!!unidade?.cadastrado}
                            simulando={simulando}
                            onModalidade={(modalidade) => setSimulacao((s) => ({ ...s, modalidade }))}
                            onPlano={(plano) => setSimulacao((s) => ({ ...s, plano }))}
                            onRestaurar={() => setSimulacao({})}
                        />

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {ITENS.map((i) => (
                                <CardFranquia
                                    key={i.item}
                                    definicao={i}
                                    linha={fatura.linhas.find((l) => l.item === i.item)!}
                                    previsto={previsao?.linhas.find((l) => l.item === i.item)?.usado ?? null}
                                    modalidade={contrato.modalidade}
                                    diasRestantes={mesCorrente ? diasNoMes - diasDecorridos : 0}
                                />
                            ))}
                        </div>

                        <FranquiaConsumo
                            fatura={fatura}
                            previsao={previsao}
                            atual={atual}
                            loginsEquipamento={foto.loginsEquipamento}
                            paineisInformados={base?.paineis_em_uso != null}
                            mesCorrente={mesCorrente}
                        />

                        <div className="grid gap-4 xl:grid-cols-[2fr_3fr]">
                            <ComparacaoPlanos modalidade={contrato.modalidade} plano={contrato.plano} totais={totaisPrevistos ?? totaisDoMes(atual)} paineis={paineis} onEscolher={(plano) => setSimulacao((s) => ({ ...s, plano }))} />
                            <Grafico meses={meses} contrato={contrato} />
                        </div>

                        <Historico meses={meses} contrato={contrato} totaisDoMes={totaisDoMes} />
                    </>
                )}
            </div>
        </div>
    )
}

function Titulo({ children, direita }: { children: React.ReactNode; direita?: React.ReactNode }) {
    return (
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b p-3 dark:border-gray-800">
            <CardTitle className="text-sm font-black uppercase text-gray-600 dark:text-gray-100">{children}</CardTitle>
            {direita}
        </CardHeader>
    )
}

const seletor = "h-8 rounded-md border border-gray-300 bg-white px-2 text-sm dark:border-gray-600 dark:bg-gray-800 dark:text-white"

function Contrato(props: {
    contrato: ContratoSiga
    cadastrado: boolean
    simulando: boolean
    onModalidade: (m: Modalidade) => void
    onPlano: (p: Plano) => void
    onRestaurar: () => void
}) {
    const { contrato, cadastrado, simulando } = props
    return (
        <Card className="py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 p-3 text-sm">
                <label className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase text-gray-500">Modalidade</span>
                    <select value={contrato.modalidade} onChange={(e) => props.onModalidade(e.target.value as Modalidade)} className={seletor}>
                        {(Object.keys(MODALIDADES) as Modalidade[]).map((m) => <option key={m} value={m}>{MODALIDADES[m]}</option>)}
                    </select>
                </label>
                <label className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase text-gray-500">Plano</span>
                    <select value={contrato.plano} onChange={(e) => props.onPlano(e.target.value as Plano)} className={seletor}>
                        {(Object.keys(PLANOS) as Plano[]).map((p) => <option key={p} value={p}>{PLANOS[p].nome}</option>)}
                    </select>
                </label>
                {contrato.inicio && (
                    <span className="text-gray-600 dark:text-gray-300">
                        <span className="text-xs font-bold uppercase text-gray-500">Início </span>
                        {format(parse(contrato.inicio, "yyyy-MM-dd", new Date()), "dd/MM/yyyy")}
                    </span>
                )}
                <span className="ml-auto text-xs text-gray-500">
                    {!cadastrado
                        ? "Unidade sem contrato cadastrado: valores simulados no plano de menor custo para o consumo."
                        : simulando
                            ? <>Simulação, não altera o contrato. <button type="button" onClick={props.onRestaurar} className="font-semibold text-blue-600 hover:underline">Voltar ao contratado</button></>
                            : "Valores do contrato. Mude plano ou modalidade para simular."}
                </span>
            </CardContent>
        </Card>
    )
}

/** Quanto a unidade pode consumir no item e quanto ainda resta. */
function CardFranquia({ definicao, linha, previsto, modalidade, diasRestantes }: {
    definicao: (typeof ITENS)[number]
    linha: LinhaFatura
    previsto: number | null
    modalidade: Modalidade
    diasRestantes: number
}) {
    const { nome, icone: Icone, mensal, unidade } = definicao
    const usado = linha.usado ?? 0
    const uso = usado / linha.franquia
    const restam = linha.franquia - usado
    const cor = corUso(uso)

    if (linha.foraDoModulo) {
        return (
            <Card className="py-4 ring-slate-300 dark:bg-gray-900 dark:ring-gray-700">
                <CardContent className="px-4 text-gray-400">
                    <p className="flex items-center gap-2 text-xs font-black uppercase"><Icone className="h-4 w-4" /> {nome}</p>
                    <p className="mt-3 text-sm">Não incluso no plano {MODALIDADES[modalidade].replace("Individual – ", "Individual de ")}.</p>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className="gap-0 py-4 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <CardContent className="px-4">
                <p className="flex items-center gap-2 text-xs font-black uppercase text-gray-500"><Icone className="h-4 w-4" /> {nome}</p>
                <p className="mt-2 text-[11px] text-gray-500">{mensal ? "Pode consumir no mês" : "Pode ter"}</p>
                <p className="text-3xl font-black tabular-nums text-gray-900 dark:text-white">
                    {numero(linha.franquia)} <span className="text-sm font-semibold text-gray-500">{unidade}</span>
                </p>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, uso * 100)}%`, backgroundColor: cor }} />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between text-xs">
                    <span className="tabular-nums text-gray-600 dark:text-gray-300">{numero(usado)} {mensal ? "usados" : "em uso"} · {Math.round(uso * 100)}%</span>
                    <span className="font-bold tabular-nums" style={{ color: cor }}>
                        {restam >= 0 ? `Restam ${numero(restam)}` : `${numero(-restam)} acima`}
                    </span>
                </div>
                {mensal && previsto != null && diasRestantes > 0 && (
                    <p className="mt-1 text-[11px] text-gray-500">
                        Previsão no mês: <span className="font-semibold tabular-nums" style={{ color: corUso(previsto / linha.franquia) }}>{numero(previsto)}</span>
                        {previsto > linha.franquia ? ` (${numero(previsto - linha.franquia)} acima)` : ""} · faltam {diasRestantes} dias
                    </p>
                )}
            </CardContent>
        </Card>
    )
}

/**
 * Barra de consumo: preenchido = usado; faixa clara = previsão até o fim do mês;
 * traço = franquia; à direita do traço, tudo é excedente (vermelho).
 */
function BarraConsumo({ usado, previsto, franquia }: { usado: number; previsto: number | null; franquia: number }) {
    const escala = Math.max(franquia, usado, previsto ?? 0) * 1.1
    const pct = (v: number) => `${(v / escala) * 100}%`
    const cor = corUso(usado / franquia)
    return (
        <div className="relative h-5 w-full overflow-hidden rounded bg-gray-100 dark:bg-gray-800">
            {previsto != null && previsto > usado && (
                <div className="absolute inset-y-0 left-0 opacity-25" style={{ width: pct(previsto), backgroundColor: corUso(previsto / franquia) }} />
            )}
            <div className="absolute inset-y-0 left-0" style={{ width: pct(Math.min(usado, franquia)), backgroundColor: cor }} />
            {usado > franquia && <div className="absolute inset-y-0 bg-red-600" style={{ left: pct(franquia), width: pct(usado - franquia) }} />}
            <div className="absolute inset-y-[-2px] w-0.5 bg-gray-900 dark:bg-white" style={{ left: pct(franquia) }} title={`Franquia ${numero(franquia)}`} />
        </div>
    )
}

function FranquiaConsumo({ fatura, previsao, atual, loginsEquipamento, paineisInformados, mesCorrente }: {
    fatura: Fatura
    previsao: Fatura | null
    atual: ConsumoMes
    loginsEquipamento: number
    paineisInformados: boolean
    mesCorrente: boolean
}) {
    const origem: Record<string, string> = {
        senhas: "Senhas emitidas no mês",
        asos: Object.entries(atual.asosPorAcao).map(([a, n]) => `${numero(n)} ${ROTULO_ACAO[a] ?? a}`).join(" · ") || "Nenhum envio no mês",
        logins: `Ativos hoje${loginsEquipamento ? `, sem ${loginsEquipamento} de painel/totem` : ""}`,
        paineis: paineisInformados ? "Informado no contrato" : "Logins de painel ativos",
    }
    const linhas = ITENS.map((i) => ({ ...i, linha: fatura.linhas.find((l) => l.item === i.item)!, prev: previsao?.linhas.find((l) => l.item === i.item) ?? null }))

    return (
        <Card className="gap-0 overflow-hidden py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <Titulo
                direita={
                    <span className="flex items-center gap-3 text-[11px] text-gray-500">
                        <Legenda cor="#059669">usado</Legenda>
                        {mesCorrente && <Legenda cor="#05966940">previsão do mês</Legenda>}
                        <span className="flex items-center gap-1"><span className="h-3 w-0.5 bg-gray-900 dark:bg-white" /> franquia</span>
                        <Legenda cor="#dc2626">excedente</Legenda>
                    </span>
                }
            >
                Franquia × consumo
            </Titulo>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 dark:bg-gray-800/60">
                        <tr>
                            <th className="min-w-48 px-3 py-2 text-left">Item</th>
                            <th className="px-3 py-2 text-right">Franquia</th>
                            <th className="px-3 py-2 text-right">Usado</th>
                            <th className="min-w-56 px-3 py-2 text-left">Consumo</th>
                            <th className="px-3 py-2 text-right">Disponível</th>
                            {mesCorrente && <th className="px-3 py-2 text-right">Previsão</th>}
                            <th className="px-3 py-2 text-right">Excedente</th>
                            <th className="px-3 py-2 text-right">Valor</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y dark:divide-gray-800">
                        {linhas.map(({ item, nome, mensal, linha: l, prev }) => {
                            const usado = l.usado ?? 0
                            const previsto = mensal && prev?.usado != null && prev.usado !== l.usado ? prev.usado : null
                            if (l.foraDoModulo) {
                                return (
                                    <tr key={item} className="text-gray-400">
                                        <td className="px-3 py-2.5 font-semibold">{nome}</td>
                                        <td className="px-3 py-2.5 text-xs" colSpan={mesCorrente ? 7 : 6}>Fora do módulo contratado: não é cobrado.</td>
                                    </tr>
                                )
                            }
                            return (
                                <tr key={item}>
                                    <td className="px-3 py-2.5">
                                        <p className="font-semibold text-gray-800 dark:text-gray-100">{nome}</p>
                                        <p className="text-[11px] text-gray-500">{origem[item]}</p>
                                    </td>
                                    <td className="px-3 py-2.5 text-right tabular-nums text-gray-500">{numero(l.franquia)}</td>
                                    <td className="px-3 py-2.5 text-right font-bold tabular-nums" style={{ color: corUso(usado / l.franquia) }}>{numero(usado)}</td>
                                    <td className="px-3 py-2.5">
                                        <BarraConsumo usado={usado} previsto={previsto} franquia={l.franquia} />
                                        <p className="mt-0.5 text-[11px] tabular-nums text-gray-500">{Math.round((usado / l.franquia) * 100)}% da franquia</p>
                                    </td>
                                    <td className="px-3 py-2.5 text-right tabular-nums">{usado <= l.franquia ? numero(l.franquia - usado) : "—"}</td>
                                    {mesCorrente && (
                                        <td className="px-3 py-2.5 text-right tabular-nums" style={previsto != null ? { color: corUso(previsto / l.franquia) } : undefined}>
                                            {previsto != null ? numero(previsto) : "—"}
                                        </td>
                                    )}
                                    <td className="px-3 py-2.5 text-right tabular-nums">{l.excedente ? <span className="font-semibold text-red-600">{numero(l.excedente)}</span> : "—"}</td>
                                    <td className="px-3 py-2.5 text-right tabular-nums">
                                        {l.valor ? <span className="font-semibold text-red-600">{formatarReais(l.valor)}</span> : "—"}
                                        <p className="whitespace-nowrap text-[10px] text-gray-400">{formatarReais(l.valorUnitario)} / un.</p>
                                    </td>
                                </tr>
                            )
                        })}
                    </tbody>
                </table>
            </div>
            <div className="grid grid-cols-1 divide-y border-t bg-gray-50 text-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0 dark:divide-gray-800 dark:border-gray-800 dark:bg-gray-800/40">
                <Valor titulo="Mensalidade" valor={formatarReais(fatura.mensalidade)} />
                <Valor titulo={mesCorrente ? "Excedentes até hoje" : "Excedentes"} valor={formatarReais(fatura.excedentes)} vermelho={fatura.excedentes > 0} />
                <Valor
                    titulo={previsao ? "Previsão do mês" : "Total do mês"}
                    valor={formatarReais((previsao ?? fatura).total)}
                    detalhe={previsao ? `Até hoje ${formatarReais(fatura.total)}` : undefined}
                    destaque
                />
            </div>
        </Card>
    )
}

function Legenda({ cor, children }: { cor: string; children: React.ReactNode }) {
    return <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: cor }} /> {children}</span>
}

function Valor({ titulo, valor, detalhe, vermelho, destaque }: { titulo: string; valor: string; detalhe?: string; vermelho?: boolean; destaque?: boolean }) {
    return (
        <div className="flex items-baseline justify-between gap-2 px-4 py-3">
            <span className="text-xs font-bold uppercase text-gray-500">{titulo}</span>
            <span className="text-right">
                <span className={cn("text-lg font-black tabular-nums text-gray-900 dark:text-white", vermelho && "text-red-600 dark:text-red-500", destaque && "text-blue-600 dark:text-blue-400")}>{valor}</span>
                {detalhe && <span className="block text-[11px] text-gray-500">{detalhe}</span>}
            </span>
        </div>
    )
}

function ComparacaoPlanos({ modalidade, plano, totais, paineis, onEscolher }: {
    modalidade: Modalidade
    plano: Plano
    totais: TotaisConsumo
    paineis: number | null
    onEscolher: (p: Plano) => void
}) {
    const linhas = (Object.keys(PLANOS) as Plano[]).map((p) => ({
        plano: p,
        fatura: calcularFatura({ id: null, cliente: "", modalidade, plano: p, inicio: null, paineis_em_uso: paineis, valor_mensal: null }, totais),
    }))
    const menor = Math.min(...linhas.map((l) => l.fatura.total))
    return (
        <Card className="gap-0 overflow-hidden py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <Titulo>Comparação de planos</Titulo>
            <table className="w-full text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 dark:bg-gray-800/60">
                    <tr>
                        <th className="px-3 py-2 text-left">Plano</th>
                        <th className="px-3 py-2 text-right">Mensalidade</th>
                        <th className="px-3 py-2 text-right">Excedentes</th>
                        <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y dark:divide-gray-800">
                    {linhas.map(({ plano: p, fatura }) => (
                        <tr key={p} className={cn(p === plano && "bg-blue-50 dark:bg-blue-500/10")}>
                            <td className="px-3 py-2">
                                <button type="button" onClick={() => onEscolher(p)} className="font-semibold text-gray-800 hover:text-blue-600 dark:text-gray-100">
                                    {PLANOS[p].nome}
                                </button>
                                {p === plano && <span className="ml-2 text-[11px] text-blue-600">atual</span>}
                                {fatura.total === menor && <span className="ml-2 text-[11px] text-emerald-600">menor custo</span>}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">{formatarReais(fatura.mensalidade)}</td>
                            <td className={cn("px-3 py-2 text-right tabular-nums", fatura.excedentes > 0 && "text-red-600")}>{fatura.excedentes ? formatarReais(fatura.excedentes) : "—"}</td>
                            <td className="px-3 py-2 text-right font-bold tabular-nums">{formatarReais(fatura.total)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="border-t px-3 py-2 text-[11px] text-gray-500 dark:border-gray-800">
                O mesmo consumo em cada plano (no mês corrente, a previsão). Clique num plano para simular.
            </p>
        </Card>
    )
}

function Grafico({ meses, contrato }: { meses: ConsumoMes[]; contrato: ContratoSiga }) {
    const plano = PLANOS[contrato.plano]
    const dados = meses.map((m) => ({ ...m, rotulo: nomeMes(m.mes, true) }))
    return (
        <Card className="gap-0 py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <Titulo>Senhas e envios de ASO por mês</Titulo>
            <div className="h-60 p-3">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dados} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} domain={[0, (maior: number) => Math.max(maior, plano.franquia.senhas)]} />
                        <Tooltip formatter={(v) => numero(Number(v))} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        {contrato.modalidade !== "aso" && <Bar dataKey="senhas" name="Senhas" fill="#2563eb" radius={[3, 3, 0, 0]} />}
                        {contrato.modalidade !== "filas" && <Bar dataKey="asos" name="Envios de ASO" fill="#059669" radius={[3, 3, 0, 0]} />}
                        <ReferenceLine y={plano.franquia.senhas} stroke="#dc2626" strokeDasharray="4 4" label={{ value: `Franquia ${plano.nome}: ${numero(plano.franquia.senhas)}`, fontSize: 10, fill: "#dc2626", position: "insideTopRight" }} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </Card>
    )
}

function Historico({ meses, contrato, totaisDoMes }: { meses: ConsumoMes[]; contrato: ContratoSiga; totaisDoMes: (m: ConsumoMes) => TotaisConsumo }) {
    const linhas = [...meses].reverse().map((m) => ({ ...m, fatura: calcularFatura(contrato, totaisDoMes(m)) }))
    const mostraSenhas = contrato.modalidade !== "aso"
    const mostraAsos = contrato.modalidade !== "filas"
    const franquia = PLANOS[contrato.plano].franquia
    return (
        <Card className="gap-0 overflow-hidden py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <Titulo>Histórico financeiro</Titulo>
            <table className="w-full text-sm">
                <thead className="bg-gray-50 text-[11px] uppercase text-gray-500 dark:bg-gray-800/60">
                    <tr>
                        <th className="px-3 py-2 text-left">Mês</th>
                        {mostraSenhas && <th className="px-3 py-2 text-right">Senhas</th>}
                        {mostraAsos && <th className="px-3 py-2 text-right">Envios de ASO</th>}
                        <th className="px-3 py-2 text-right">Mensalidade</th>
                        <th className="px-3 py-2 text-right">Excedentes</th>
                        <th className="px-3 py-2 text-right">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y dark:divide-gray-800">
                    {linhas.map((l) => (
                        <tr key={l.mes}>
                            <td className="px-3 py-1.5 capitalize">{nomeMes(l.mes)}</td>
                            {mostraSenhas && <td className="px-3 py-1.5 text-right tabular-nums" style={{ color: corUso(l.senhas / franquia.senhas) }}>{numero(l.senhas)}</td>}
                            {mostraAsos && <td className="px-3 py-1.5 text-right tabular-nums" style={{ color: corUso(l.asos / franquia.asos) }}>{numero(l.asos)}</td>}
                            <td className="px-3 py-1.5 text-right tabular-nums">{formatarReais(l.fatura.mensalidade)}</td>
                            <td className={cn("px-3 py-1.5 text-right tabular-nums", l.fatura.excedentes > 0 && "text-red-600")}>{l.fatura.excedentes ? formatarReais(l.fatura.excedentes) : "—"}</td>
                            <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{formatarReais(l.fatura.total)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <p className="border-t px-3 py-2 text-[11px] text-gray-500 dark:border-gray-800">
                Usuários e painéis na posição de hoje: o banco não guarda o histórico deles.
            </p>
        </Card>
    )
}
