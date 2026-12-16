"use client"

/**
 * Dashboard > Agendamentos: indicadores do time de agendamento (fase 4).
 * Ocupação dos próximos dias, horários disponíveis, adesão à agenda,
 * comparecimento, encaixe, agendados no dia, pontualidade, cancelados, agendados × corpo médico por faixa de horário e recortes por
 * empresa e tipo de compromisso. Respeita o período e o turno do dashboard.
 */

import { useMemo, useState } from "react"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import { ArrowDown, ArrowUp, ArrowUpDown, FileText, Info, RefreshCcw, Search } from "lucide-react"
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    LabelList,
    Legend,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { Turno } from "@/lib/turno"
import {
    calcularIndicadoresAgendamento,
    carregarIndicadoresAgendamento,
    formatarPercentual,
    TOLERANCIA_PONTUALIDADE_MIN,
    type LinhaFaixa,
    type LinhaRecorte,
} from "@/lib/indicadores-agendamento"
import { ProximosDias } from "./ProximosDias"

const COR = {
    compareceram: "#10b981",
    faltas: "#ef4444",
    pendentes: "#94a3b8",
    encaixes: "#f59e0b",
    agendados: "#3b82f6",
    chegadas: "#f59e0b",
}

/** Dias com agendados e sem consulta de vagas ficam fora da capacidade e da adesão. */
function avisoSemVagas(dias: number): string {
    return dias ? ` · ${dias} ${dias === 1 ? "dia sem consulta" : "dias sem consulta"}` : ""
}

/** Não comparecimento: até 10% verde, até 20% âmbar, acima vermelho. */
function classeFalta(taxa: number | null): string {
    if (taxa === null) return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
    if (taxa < 0.1) return "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
    if (taxa < 0.2) return "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
    return "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
}

export function AgendamentosDashboard({
    unidadeId,
    dataInicio,
    dataFim,
    periodo,
    turno,
}: {
    unidadeId: string
    dataInicio: Date
    dataFim: Date
    periodo: string
    turno: Turno
}) {
    const inicio = format(dataInicio, "yyyy-MM-dd")
    const fim = format(dataFim, "yyyy-MM-dd")

    const { data: dados, isFetching, error } = useQuery({
        queryKey: ["dashboard", "agendamentos", inicio, fim, unidadeId],
        queryFn: () => carregarIndicadoresAgendamento(unidadeId, inicio, fim),
        enabled: !!unidadeId,
        placeholderData: (anterior) => anterior,
        staleTime: 30000,
        refetchOnWindowFocus: false,
    })

    const ind = useMemo(() => (dados ? calcularIndicadoresAgendamento(dados, turno) : null), [dados, turno])

    if (error) {
        return (
            <Card className="ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
                <CardContent className="p-6 text-center text-sm text-red-500">
                    Não foi possível carregar os indicadores de agendamento.
                </CardContent>
            </Card>
        )
    }

    if (!ind) {
        return (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-gray-500">
                <RefreshCcw className="h-4 w-4 animate-spin" /> Carregando indicadores...
            </div>
        )
    }

    const pont = ind.pontualidade
    const totalPont = pont.adiantados + pont.noHorario + pont.atrasados

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-gray-500">
                    Agendamentos do SOC × atendimentos de <b>{periodo}</b>. Faltas contam só dias encerrados; agendados de hoje que ainda não chegaram ficam como pendentes.
                </p>
                <div className="flex items-center gap-2">
                    {isFetching && <RefreshCcw className="h-3.5 w-3.5 animate-spin text-emerald-500" />}
                    <Link
                        href={`/sistema-filas/relatorios/agendamentos?inicio=${inicio}&fim=${fim}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-sky-700"
                    >
                        <FileText className="h-3.5 w-3.5" /> Relatório analítico
                    </Link>
                </div>
            </div>

            {/* PRÓXIMOS DIAS: não depende do período do filtro */}
            {/* RESUMO: 5 cards na primeira linha e 4 na segunda, ocupando a largura toda */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-20 lg:*:col-span-4 lg:*:nth-[n+6]:col-span-5">
                <Indicador
                    titulo="Horários disponíveis"
                    valor={ind.agenda.capacidade === null ? "—" : String(ind.agenda.capacidade)}
                    detalhe={
                        ind.agenda.capacidade === null
                            ? "sem consulta de vagas do SOC no período"
                            : `vagas oferecidas · ${ind.agenda.livres} livres${avisoSemVagas(ind.agenda.diasSemVagas)}`
                    }
                />
                <Indicador
                    titulo="Agendados"
                    valor={String(ind.agendados)}
                    detalhe={ind.pendentes ? `${ind.pendentes} ainda não chegaram` : "no período"}
                />
                <Indicador
                    titulo="% Adesão à agenda"
                    valor={formatarPercentual(ind.agenda.adesao)}
                    cor={COR.agendados}
                    detalhe={
                        ind.agenda.capacidade === null
                            ? "depende dos horários disponíveis"
                            : `${ind.agenda.ocupadas} de ${ind.agenda.capacidade} vagas ocupadas`
                    }
                    barra={ind.agenda.adesao}
                />
                <Indicador
                    titulo="% Comparecimento"
                    valor={formatarPercentual(ind.taxaComparecimento)}
                    cor={COR.compareceram}
                    detalhe={`${ind.compareceram} compareceram`}
                    barra={ind.taxaComparecimento}
                />
                <Indicador
                    titulo="% Não comparecimento"
                    valor={formatarPercentual(ind.taxaFalta)}
                    cor={COR.faltas}
                    detalhe={`${ind.faltas} faltas${ind.atrasadosHoje ? ` · hoje, ${ind.atrasadosHoje} atrasados sem chegar` : ""}`}
                    barra={ind.taxaFalta}
                />
                <Indicador
                    titulo="% Encaixe"
                    valor={formatarPercentual(ind.taxaEncaixe)}
                    cor={COR.encaixes}
                    detalhe={`${ind.encaixes} de ${ind.atendimentos} atendimentos`}
                    barra={ind.taxaEncaixe}
                />
                <Indicador
                    titulo="Agendados no dia"
                    valor={String(ind.agendadosNoDia)}
                    detalhe={`${formatarPercentual(ind.agendados ? ind.agendadosNoDia / ind.agendados : null)} dos agendados (sem antecedência)`}
                />
                <Indicador titulo="Cancelados / remarcados" valor={String(ind.cancelados)} detalhe="saíram da agenda do SOC" />
                <Indicador
                    titulo="Pontualidade"
                    valor={formatarPercentual(totalPont ? pont.noHorario / totalPont : null)}
                    detalhe={`no horário (±${TOLERANCIA_PONTUALIDADE_MIN} min) · ${pont.adiantados} adiantados · ${pont.atrasados} atrasados`}
                    barra={totalPont ? pont.noHorario / totalPont : null}
                    cor="#0ea5e9"
                />
            </div>

            <ProximosDias unidadeId={unidadeId} turno={turno} />

            {/* POR DIA */}
            <Card className="ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
                <CardHeader className="border-b p-3 dark:border-gray-800">
                    <CardTitle className="text-sm font-black uppercase text-gray-600 dark:text-gray-100">Comparecimento e encaixe por dia</CardTitle>
                    <p className="text-[11px] text-gray-500">
                        Primeira barra: horários disponíveis na agenda do SOC. Segunda: o que aconteceu com os agendados, mais os encaixes. Dia sem a primeira barra não teve consulta de vagas.
                    </p>
                </CardHeader>
                <CardContent className="p-3">
                    {ind.porDia.length === 0 ? (
                        <Vazio />
                    ) : (
                        <div className="h-72">
                            <ResponsiveContainer>
                                <BarChart barGap={2} data={ind.porDia.map((d) => ({ ...d, dia: d.data.slice(8, 10) + "/" + d.data.slice(5, 7) }))}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                                    <XAxis dataKey="dia" fontSize={11} />
                                    <YAxis allowDecimals={false} fontSize={11} />
                                    <Tooltip cursor={{ fillOpacity: 0.08 }} />
                                    <Legend wrapperStyle={{ fontSize: 11 }} itemSorter={null} />
                                    <Bar dataKey="capacidade" name="Horários disponíveis" stackId="agenda" fill={COR.agendados} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                                    <Bar dataKey="compareceram" name="Compareceram" stackId="ag" fill={COR.compareceram} isAnimationActive={false} />
                                    <Bar dataKey="faltas" name="Faltas" stackId="ag" fill={COR.faltas} isAnimationActive={false} />
                                    <Bar dataKey="pendentes" name="Pendentes" stackId="ag" fill={COR.pendentes} isAnimationActive={false} />
                                    <Bar dataKey="encaixes" name="Encaixe" stackId="ag" fill={COR.encaixes} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* CORPO MÉDICO */}
            <CorpoMedico faixas={ind.porFaixa} />

            {/* RECORTES */}
            <div className="grid grid-cols-1 gap-6 2xl:grid-cols-2">
                <TabelaRecorte titulo="Por empresa" coluna="Empresa" linhas={ind.porEmpresa} busca />
                <TabelaRecorte titulo="Por tipo de compromisso" coluna="Tipo" linhas={ind.porTipo} />
            </div>
        </div>
    )
}

function Indicador({ titulo, valor, cor, detalhe, barra }: { titulo: string; valor: string; cor?: string; detalhe?: string; barra?: number | null }) {
    return (
        <Card className="justify-center overflow-hidden py-4 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600" style={cor ? { borderTop: `3px solid ${cor}` } : undefined}>
            <CardContent className="px-3 text-center">
                <p className="text-[10px] font-black uppercase tracking-wide text-gray-500">{titulo}</p>
                <p className="mt-1 text-2xl font-black tabular-nums text-gray-900 dark:text-white" style={cor ? { color: cor } : undefined}>
                    {valor}
                </p>
                {barra !== undefined && (
                    <div className="mx-auto mt-1.5 h-1.5 w-full max-w-36 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, (barra ?? 0) * 100)}%`, backgroundColor: cor }} />
                    </div>
                )}
                {detalhe && <p className="mt-2 text-[11px] leading-tight text-gray-500">{detalhe}</p>}
            </CardContent>
        </Card>
    )
}

function Vazio() {
    return <p className="p-6 text-center text-xs text-gray-500">Sem agendamentos ou atendimentos no período.</p>
}

/** Agendados e chegadas por hora contra os profissionais que atenderam de fato. */
function CorpoMedico({ faixas }: { faixas: LinhaFaixa[] }) {
    const visiveis = faixas.filter((f) => f.agendados || f.chegadas || f.atendendo)
    const maxCarga = Math.max(0, ...visiveis.map((f) => f.agendadosPorProfissional ?? 0))
    // Eixo do primeiro ao último horário com movimento (sem as pontas vazias).
    const comMovimento = (f: LinhaFaixa) => f.agendados > 0 || f.chegadas > 0 || f.atendendo > 0
    const primeiro = faixas.findIndex(comMovimento)
    const ultimo = faixas.length - 1 - [...faixas].reverse().findIndex(comMovimento)
    const grafico = (primeiro < 0 ? [] : faixas.slice(primeiro, ultimo + 1)).map((f) => ({
        ...f,
        carga: f.agendadosPorProfissional ?? 0,
        alerta: f.semProfissional ? 1 : 0,
    }))

    return (
        <Card className="ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <CardHeader className="space-y-2 border-b p-3 dark:border-gray-800">
                <CardTitle className="text-sm font-black uppercase text-gray-600 dark:text-gray-100">Aderência ao corpo médico por faixa de horário</CardTitle>
                <div className="flex gap-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500" />
                    <p>
                        Médias por dia. <b>Atendendo</b>: profissionais diferentes que de fato iniciaram algum exame na faixa. <b>Agendados por profissional</b>: agendados ÷ atendendo;
                        quanto mais alta e escura a barra, mais carregada a faixa. Faixa em que pacientes agendados chegaram e ninguém atendeu aparece como &quot;sem prof.&quot; em vermelho.
                    </p>
                </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 p-3 xl:grid-cols-5">
                <div className="space-y-3 xl:col-span-3">
                    {grafico.length === 0 ? (
                        <Vazio />
                    ) : (
                        <>
                            <div>
                                <p className="mb-1 text-[11px] font-black uppercase text-gray-500">Demanda por hora (média por dia)</p>
                                <div className="h-52">
                                    <ResponsiveContainer>
                                        <BarChart data={grafico} barGap={2} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                                            <XAxis dataKey="faixa" fontSize={11} tickLine={false} />
                                            <YAxis fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                                            <Tooltip cursor={{ fillOpacity: 0.08 }} />
                                            <Legend wrapperStyle={{ fontSize: 11 }} />
                                            <Bar dataKey="agendados" name="Agendados" fill={COR.agendados} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                                            <Bar dataKey="chegadas" name="Chegadas" fill={COR.chegadas} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                            <div>
                                <p className="mb-1 text-[11px] font-black uppercase text-gray-500">
                                    Agendados por profissional <span className="font-normal normal-case">(quanto mais alta e escura, mais carregada a faixa)</span>
                                </p>
                                <div className="h-36">
                                    <ResponsiveContainer>
                                        <BarChart data={grafico} margin={{ top: 14, right: 8, bottom: 0, left: -12 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.3} />
                                            <XAxis dataKey="faixa" fontSize={11} tickLine={false} />
                                            <YAxis fontSize={11} allowDecimals={false} tickLine={false} axisLine={false} />
                                            <Tooltip cursor={{ fillOpacity: 0.08 }} content={<DicaCarga />} />
                                            <Bar dataKey="carga" name="Agendados por profissional" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                                                {grafico.map((f) => (
                                                    <Cell key={f.faixa} fill={`rgba(59, 130, 246, ${0.3 + (maxCarga && f.carga ? f.carga / maxCarga : 0) * 0.7})`} />
                                                ))}
                                                <LabelList dataKey="alerta" content={RotuloSemProfissional} />
                                            </Bar>
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </>
                    )}
                </div>
                <div className="overflow-x-auto rounded-lg border border-gray-100 xl:col-span-2 dark:border-gray-800">
                    <table className="w-full text-xs">
                        <thead className="bg-gray-50 text-[10px] uppercase tracking-wide text-gray-500 dark:bg-gray-800/50">
                            <tr>
                                <th className="p-2 text-left">Faixa</th>
                                <th className="p-2 text-right">Agend.</th>
                                <th className="p-2 text-right">Cheg.</th>
                                <th className="p-2 text-right">Atend.</th>
                                <th className="p-2 text-right">Agend./prof.</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visiveis.map((f) => {
                                const intensidade = maxCarga && f.agendadosPorProfissional ? f.agendadosPorProfissional / maxCarga : 0
                                return (
                                    <tr key={f.faixa} className="border-t tabular-nums dark:border-gray-800">
                                        <td className="p-2 font-black">{f.faixa}</td>
                                        <td className="p-2 text-right">{f.agendados.toLocaleString("pt-BR")}</td>
                                        <td className="p-2 text-right">{f.chegadas.toLocaleString("pt-BR")}</td>
                                        <td className="p-2 text-right font-bold">{f.atendendo.toLocaleString("pt-BR")}</td>
                                        <td className="p-1.5 text-right">
                                            {f.semProfissional ? (
                                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-black uppercase text-red-700 dark:bg-red-500/20 dark:text-red-300">sem prof.</span>
                                            ) : f.agendadosPorProfissional === null ? (
                                                <span className="text-slate-400">—</span>
                                            ) : (
                                                <span
                                                    className={cn("inline-block min-w-10 rounded px-1.5 py-0.5 text-center font-black", intensidade > 0.6 && "text-white")}
                                                    style={{ backgroundColor: `rgba(59, 130, 246, ${0.12 + intensidade * 0.78})` }}
                                                >
                                                    {f.agendadosPorProfissional.toLocaleString("pt-BR")}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            </CardContent>
        </Card>
    )
}

/** Dica do gráfico de carga: agendados, profissionais e a divisão. */
function DicaCarga({ active, payload }: { active?: boolean; payload?: { payload: LinhaFaixa }[] }) {
    const f = payload?.[0]?.payload
    if (!active || !f) return null
    return (
        <div className="rounded-lg border bg-white p-2 text-xs shadow-md dark:border-gray-700 dark:bg-gray-900">
            <p className="mb-1 font-black">{f.faixa}</p>
            <p>Agendados: <b>{f.agendados.toLocaleString("pt-BR")}</b></p>
            <p>Profissionais atendendo: <b>{f.atendendo.toLocaleString("pt-BR")}</b></p>
            <p className="mt-1 font-bold">
                {f.semProfissional
                    ? "Agendados chegaram e ninguém atendeu"
                    : f.agendadosPorProfissional === null
                      ? f.agendados > 0 ? "Ninguém atendeu nesta faixa" : "Sem agendados"
                      : `${f.agendadosPorProfissional.toLocaleString("pt-BR")} agendados por profissional`}
            </p>
        </div>
    )
}

/** Marca "sem prof." na faixa em que agendados chegaram e ninguém atendeu. */
function RotuloSemProfissional(props: { x?: number | string; y?: number | string; width?: number | string; value?: unknown }) {
    if (!props.value) return null
    const x = Number(props.x) + Number(props.width) / 2
    return (
        <text x={x} y={Number(props.y) - 4} textAnchor="middle" fontSize={10} fontWeight={800} fill="#dc2626">
            sem prof.
        </text>
    )
}

type ColunaRecorte = "rotulo" | "agendados" | "compareceram" | "faltas" | "taxaFalta"

function TabelaRecorte({ titulo, coluna, linhas, busca = false }: { titulo: string; coluna: string; linhas: LinhaRecorte[]; busca?: boolean }) {
    const [termo, setTermo] = useState("")
    const [ordem, setOrdem] = useState<{ coluna: ColunaRecorte; direcao: "asc" | "desc" }>({ coluna: "agendados", direcao: "desc" })

    const ordenar = (c: ColunaRecorte) =>
        setOrdem((atual) => (atual.coluna === c ? { coluna: c, direcao: atual.direcao === "asc" ? "desc" : "asc" } : { coluna: c, direcao: c === "rotulo" ? "asc" : "desc" }))

    const filtradas = useMemo(() => {
        const t = termo.trim().toLowerCase()
        const lista = t ? linhas.filter((l) => l.rotulo.toLowerCase().includes(t) || l.chave.includes(t)) : [...linhas]
        const sinal = ordem.direcao === "asc" ? 1 : -1
        return lista.sort((a, b) => {
            if (ordem.coluna === "rotulo") return sinal * a.rotulo.localeCompare(b.rotulo, "pt-BR")
            return sinal * (((a[ordem.coluna] as number | null) ?? -1) - ((b[ordem.coluna] as number | null) ?? -1))
        })
    }, [linhas, termo, ordem])

    const totais = filtradas.reduce(
        (t, l) => ({ agendados: t.agendados + l.agendados, compareceram: t.compareceram + l.compareceram, faltas: t.faltas + l.faltas, pendentes: t.pendentes + l.pendentes }),
        { agendados: 0, compareceram: 0, faltas: 0, pendentes: 0 }
    )
    const taxaTotal = totais.compareceram + totais.faltas ? totais.faltas / (totais.compareceram + totais.faltas) : null

    const th = (c: ColunaRecorte, texto: string, alinhar: "left" | "right" = "right") => (
        <ThOrdenavel coluna={c} ativa={ordem.coluna === c} direcao={ordem.direcao} alinhar={alinhar} onClick={() => ordenar(c)}>
            {texto}
        </ThOrdenavel>
    )

    return (
        <Card className="overflow-hidden ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b p-3 dark:border-gray-800">
                <CardTitle className="text-sm font-black uppercase text-gray-600 dark:text-gray-100">
                    {titulo} <span className="text-[11px] font-bold text-gray-400">({filtradas.length})</span>
                </CardTitle>
                {busca && (
                    <div className="flex items-center gap-1.5 rounded-lg border px-2 dark:border-gray-700">
                        <Search className="h-3.5 w-3.5 text-gray-400" />
                        <Input value={termo} onChange={(e) => setTermo(e.target.value)} placeholder="Buscar empresa ou código" className="h-8 w-56 border-none px-1 text-xs shadow-none" />
                    </div>
                )}
            </CardHeader>
            <CardContent className="p-0">
                {linhas.length === 0 ? (
                    <Vazio />
                ) : (
                    <div className="max-h-[480px] overflow-auto">
                        <table className="w-full text-xs">
                            <thead className="sticky top-0 z-10 bg-gray-50 text-[10px] text-gray-500 dark:bg-gray-800">
                                <tr>
                                    {th("rotulo", coluna, "left")}
                                    {th("agendados", "Agendados")}
                                    <th className="p-2 text-left uppercase">Distribuição</th>
                                    {th("compareceram", "Vieram")}
                                    {th("faltas", "Faltas")}
                                    {th("taxaFalta", "Não comparec.")}
                                </tr>
                            </thead>
                            <tbody>
                                {filtradas.map((l) => (
                                    <tr key={l.chave} className="border-t tabular-nums hover:bg-gray-50 dark:border-gray-800 dark:hover:bg-gray-800/40">
                                        <td className="max-w-64 truncate p-2 font-bold" title={l.rotulo}>{l.rotulo}</td>
                                        <td className="p-2 text-right font-black">{l.agendados}</td>
                                        <td className="p-2"><BarraComparecimento linha={l} /></td>
                                        <td className="p-2 text-right text-emerald-600">{l.compareceram}</td>
                                        <td className="p-2 text-right text-red-500">{l.faltas}</td>
                                        <td className="p-2 text-right">
                                            <span className={cn("inline-block min-w-14 rounded-full px-2 py-0.5 text-center text-[11px] font-black", classeFalta(l.taxaFalta))}>
                                                {formatarPercentual(l.taxaFalta)}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot className="sticky bottom-0 bg-gray-100 font-black tabular-nums dark:bg-gray-800">
                                <tr className="border-t-2 dark:border-gray-700">
                                    <td className="p-2 uppercase text-[10px] text-gray-500">Total</td>
                                    <td className="p-2 text-right">{totais.agendados}</td>
                                    <td className="p-2"><BarraComparecimento linha={totais} /></td>
                                    <td className="p-2 text-right text-emerald-600">{totais.compareceram}</td>
                                    <td className="p-2 text-right text-red-500">{totais.faltas}</td>
                                    <td className="p-2 text-right">
                                        <span className={cn("inline-block min-w-14 rounded-full px-2 py-0.5 text-center text-[11px]", classeFalta(taxaTotal))}>{formatarPercentual(taxaTotal)}</span>
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

function ThOrdenavel({
    ativa,
    direcao,
    alinhar,
    onClick,
    children,
}: {
    coluna: ColunaRecorte
    ativa: boolean
    direcao: "asc" | "desc"
    alinhar: "left" | "right"
    onClick: () => void
    children: string
}) {
    return (
        <th className={cn("p-2", alinhar === "left" ? "text-left" : "text-right")}>
            <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-1 uppercase hover:text-blue-600", ativa && "text-blue-600")}>
                {children}
                {!ativa ? <ArrowUpDown className="h-3 w-3 opacity-40" /> : direcao === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
            </button>
        </th>
    )
}

/** Barra empilhada: vieram (verde), faltas (vermelho), pendentes (cinza). */
function BarraComparecimento({ linha }: { linha: { agendados: number; compareceram: number; faltas: number; pendentes: number } }) {
    const total = linha.compareceram + linha.faltas + linha.pendentes
    if (!total) return <span className="text-gray-400">—</span>
    const partes: [number, string, string][] = [
        [linha.compareceram, COR.compareceram, "Vieram"],
        [linha.faltas, COR.faltas, "Faltas"],
        [linha.pendentes, COR.pendentes, "Pendentes"],
    ]
    return (
        <div className="flex h-2 min-w-28 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
            {partes.map(([qtd, cor, nome]) =>
                qtd > 0 ? <div key={nome} title={`${nome}: ${qtd}`} style={{ width: `${(qtd / total) * 100}%`, backgroundColor: cor }} /> : null
            )}
        </div>
    )
}
