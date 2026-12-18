"use client"

/**
 * Relatórios > Agendamentos: agendados do SOC e comparecimento. Mesmo padrão
 * visual e de uso do relatório de atendimento (relatorios/geral).
 */

import { Suspense, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { format } from "date-fns"
import { Calendar1, CalendarCheck2, Loader2, Search, Table as TableIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"
import { toast } from "sonner"

import { FiltroMultiplo } from "@/components/relatorios/FiltroMultiplo"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { hojeSaoPaulo } from "@/lib/agendamentos"
import { formatarPercentual } from "@/lib/indicadores-agendamento"
import {
    carregarRelatorioAgendamentos,
    dataBr,
    filtrarRelatorio,
    resumir,
    ROTULO_SITUACAO,
    totalizar,
    type LinhaRelatorio,
    type ResumoRelatorio,
    type SituacaoComparecimento,
} from "@/lib/relatorio-agendamentos"
import { PERFIS_ENVIO_FALTAS } from "@/lib/faltas-email"
import { opcoesFiltro } from "@/lib/opcoes-filtro"
import { exportarRelatorioAgendamentos } from "@/lib/relatorio-agendamentos-excel"
import { supabase } from "@/lib/supabase"
import type { Turno } from "@/lib/turno"
import { cn } from "@/lib/utils"
import { EnviarFaltas } from "./EnviarFaltas"
import { ImprimirAgendamentos } from "./ImprimirAgendamentos"
import { TabelaAnalitica, TabelaResumo, type ColunaOrdem, type ColunaResumo, type Ordem } from "./Tabelas"

const LINHAS_POR_VEZ = 100
const CAMPO = "w-full p-2 bg-background border border-border rounded-xl text-sm"
const ROTULO = "block text-[10px] font-black text-gray-400 uppercase"

const OPCOES_SITUACAO = (Object.keys(ROTULO_SITUACAO) as SituacaoComparecimento[]).map((s) => ({ valor: s, rotulo: ROTULO_SITUACAO[s] }))

type Agrupamento = "nenhum" | "empresa" | "tipo" | "dia"
type Dias = "hoje" | "ontem" | "semana" | "quinzena" | "mes" | "proximos" | "personalizado"
interface Periodo { inicio: string; fim: string }

const COLUNA_RESUMO: Record<Agrupamento, string> = { nenhum: "", empresa: "Empresa", tipo: "Tipo de atendimento", dia: "Data" }

/** Dias a somar em hoje: [início, fim]. */
const INTERVALO: Record<Exclude<Dias, "personalizado">, [number, number]> = {
    hoje: [0, 0],
    ontem: [-1, -1],
    semana: [-6, 0],
    quinzena: [-14, 0],
    mes: [-29, 0],
    proximos: [0, 6],
}

function somarDias(iso: string, dias: number): string {
    const d = new Date(`${iso}T12:00:00Z`)
    d.setUTCDate(d.getUTCDate() + dias)
    return d.toISOString().slice(0, 10)
}

const dataValida = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

/** null = sem valor: fica sempre no fim, nas duas direções. */
const chaveOrdem: Record<ColunaOrdem, (l: LinhaRelatorio) => string | null> = {
    horario: (l) => `${l.data} ${l.horario ?? "99"}`,
    nome: (l) => l.nome,
    tipo: (l) => l.tipoRotulo,
    chegada: (l) => (l.chegada ? `${l.data} ${l.chegada}` : null),
    situacao: (l) => ROTULO_SITUACAO[l.situacao],
}

function comparar(a: string | number | null, b: string | number | null, direcao: 1 | -1): number {
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
    return direcao * (typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "pt-BR"))
}

export default function PaginaRelatorioAgendamentos() {
    return (
        <Suspense fallback={null}>
            <RelatorioAgendamentos />
        </Suspense>
    )
}

function RelatorioAgendamentos() {
    // Atalho do dashboard: ?inicio=yyyy-mm-dd&fim=yyyy-mm-dd já abre carregado.
    const parametros = useSearchParams()
    const [doAtalho] = useState<Periodo | null>(() => {
        const inicio = parametros.get("inicio")
        const fim = parametros.get("fim")
        return dataValida(inicio) && dataValida(fim) && inicio <= fim ? { inicio, fim } : null
    })
    const [dias, setDias] = useState<Dias>(doAtalho ? "personalizado" : "hoje")
    const [range, setRange] = useState<DateRange | undefined>(() =>
        doAtalho ? { from: new Date(`${doAtalho.inicio}T12:00:00`), to: new Date(`${doAtalho.fim}T12:00:00`) } : undefined
    )
    /** Período carregado na tela: só muda em "Carregar Dados". */
    const [carregado, setCarregado] = useState<Periodo | null>(doAtalho)

    const [turno, setTurno] = useState<Turno>("dia")
    const [empresas, setEmpresas] = useState<string[]>([])
    const [tipos, setTipos] = useState<string[]>([])
    const [situacoes, setSituacoes] = useState<string[]>([])
    const [busca, setBusca] = useState("")
    const [agrupamento, setAgrupamento] = useState<Agrupamento>("nenhum")
    const [ordem, setOrdem] = useState<Ordem<ColunaOrdem>>({ coluna: "horario", direcao: 1 })
    /** null = ordem inicial: maior volume primeiro; por dia, a data. */
    const [ordemResumo, setOrdemResumo] = useState<Ordem<ColunaResumo> | null>(null)
    const [limite, setLimite] = useState(LINHAS_POR_VEZ)
    const [unidade, setUnidade] = useState<{ id: string; logo: string; enviaFaltas: boolean } | null>(null)

    useEffect(() => {
        const carregarUnidade = async () => {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return
            const { data: perfil, error } = await supabase.from("profiles").select("unidade_id, role").eq("id", user.id).single()
            if (error || !perfil?.unidade_id) {
                toast.error("Não foi possível identificar a unidade do usuário.")
                return
            }
            const { data } = await supabase.from("unidades").select("logo_url").eq("id", perfil.unidade_id).single()
            setUnidade({ id: perfil.unidade_id, logo: data?.logo_url ?? "", enviaFaltas: PERFIS_ENVIO_FALTAS.includes(perfil.role) })
        }
        void carregarUnidade()
    }, [])

    const { data: linhas, isFetching, error, refetch } = useQuery({
        queryKey: ["relatorio-agendamentos", unidade?.id, carregado?.inicio, carregado?.fim],
        queryFn: () => carregarRelatorioAgendamentos(unidade!.id, carregado!.inicio, carregado!.fim),
        enabled: !!unidade && !!carregado,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
    })

    const carregar = () => {
        let periodo: Periodo
        if (dias === "personalizado") {
            if (!range?.from) {
                toast.warning("Selecione o período.")
                return
            }
            periodo = { inicio: format(range.from, "yyyy-MM-dd"), fim: format(range.to ?? range.from, "yyyy-MM-dd") }
        } else {
            const [de, ate] = INTERVALO[dias]
            periodo = { inicio: somarDias(hojeSaoPaulo(), de), fim: somarDias(hojeSaoPaulo(), ate) }
        }
        setLimite(LINHAS_POR_VEZ)
        if (periodo.inicio === carregado?.inicio && periodo.fim === carregado?.fim) {
            void refetch()
            return
        }
        // As opções de empresa e tipo vêm dos dados: limpa as escolhas do período anterior.
        setEmpresas([])
        setTipos([])
        setCarregado(periodo)
    }

    const opcoes = useMemo(() => {
        const todas = linhas ?? []
        const filtros = { empresas, tipos, situacoes: situacoes as SituacaoComparecimento[], busca, turno }
        return {
            empresas: opcoesFiltro(filtrarRelatorio(todas, { ...filtros, empresas: [] }), todas, empresas, (l) => [l.codigoEmpresa, l.empresa]),
            tipos: opcoesFiltro(filtrarRelatorio(todas, { ...filtros, tipos: [] }), todas, tipos, (l) => [l.tipo, l.tipoRotulo]),
        }
    }, [linhas, empresas, tipos, situacoes, busca, turno])

    const relatorio = useMemo(() => {
        const chave = chaveOrdem[ordem.coluna]
        const filtradas = filtrarRelatorio(linhas ?? [], { empresas, tipos, situacoes: situacoes as SituacaoComparecimento[], busca, turno })
            .sort((a, b) => comparar(chave(a), chave(b), ordem.direcao))
        const porVolume = (a: ResumoRelatorio, b: ResumoRelatorio) => b.agendados - a.agendados || a.rotulo.localeCompare(b.rotulo, "pt-BR")
        return {
            linhas: filtradas,
            total: totalizar(filtradas),
            porEmpresa: resumir(filtradas, (l) => ({ chave: l.codigoEmpresa, rotulo: l.empresa })).sort(porVolume),
            porTipo: resumir(filtradas, (l) => ({ chave: l.tipo, rotulo: l.tipoRotulo })).sort(porVolume),
            porDia: resumir(filtradas, (l) => ({ chave: l.data, rotulo: dataBr(l.data) })).sort((a, b) => a.chave.localeCompare(b.chave)),
        }
    }, [linhas, empresas, tipos, situacoes, busca, turno, ordem])

    const { total } = relatorio
    const resumoInicial = agrupamento === "empresa" ? relatorio.porEmpresa : agrupamento === "tipo" ? relatorio.porTipo : agrupamento === "dia" ? relatorio.porDia : null
    // Por dia, a primeira coluna ordena pela data (chave), não pelo texto dd/mm/aaaa.
    const campoResumo = ordemResumo?.coluna === "rotulo" && agrupamento === "dia" ? "chave" : ordemResumo?.coluna
    const resumo = resumoInicial && ordemResumo && campoResumo
        ? [...resumoInicial].sort((a, b) => comparar(a[campoResumo], b[campoResumo], ordemResumo.direcao))
        : resumoInicial
    const textoPeriodo = !carregado ? "" : carregado.inicio === carregado.fim ? dataBr(carregado.inicio) : `${dataBr(carregado.inicio)} a ${dataBr(carregado.fim)}`
    const semDados = isFetching || relatorio.linhas.length === 0

    const exportar = () => {
        if (!carregado) return
        try {
            exportarRelatorioAgendamentos({ ...relatorio, ...carregado })
            toast.success("Exportado para Excel.")
        } catch (e) {
            console.error(e)
            toast.error("Erro ao exportar para Excel.")
        }
    }

    const ordenar = (coluna: ColunaOrdem) =>
        setOrdem((atual) => ({ coluna, direcao: atual.coluna === coluna && atual.direcao === 1 ? -1 : 1 }))

    // Números começam do maior para o menor; o nome, de A a Z.
    const ordenarResumo = (coluna: ColunaResumo) =>
        setOrdemResumo((atual) => ({ coluna, direcao: atual?.coluna === coluna ? (atual.direcao === 1 ? -1 : 1) : coluna === "rotulo" ? 1 : -1 }))

    return (
        <div className="min-h-screen rounded-xl bg-gray-500/20 p-2">
            <div className="mx-auto w-full space-y-6">
                {/* HEADER */}
                <div className="flex flex-col gap-3 rounded-2xl border border-gray-700 bg-gray-900 p-4 shadow-xl md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-4">
                        <div className="rounded-xl bg-blue-500/20 p-3 text-blue-400">
                            <CalendarCheck2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h1 className="text-xl font-black uppercase text-white">Relatório de Agendamentos e Comparecimento</h1>
                            <p className="text-[10px] font-bold uppercase italic tracking-widest text-gray-400">
                                Agenda do SOC e comparecimento{textoPeriodo && ` · ${textoPeriodo}`}
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                        <Button onClick={exportar} disabled={semDados} className="bg-emerald-600 hover:bg-emerald-800"><TableIcon className="mr-2 h-4 w-4" /> Exportar Excel</Button>
                        <ImprimirAgendamentos
                            titulo={`Agendamentos e comparecimento - ${textoPeriodo}`}
                            logo={unidade?.logo ?? ""}
                            linhas={relatorio.linhas}
                            resumo={resumo}
                            coluna={COLUNA_RESUMO[agrupamento]}
                            total={total}
                            desabilitado={semDados}
                        />
                        {unidade?.enviaFaltas && (
                            <EnviarFaltas
                                linhas={relatorio.linhas}
                                inicio={carregado?.inicio ?? ""}
                                fim={carregado?.fim ?? ""}
                                unidadeId={unidade.id}
                                desabilitado={semDados}
                            />
                        )}
                    </div>
                </div>

                {/* FILTROS */}
                <div className="space-y-4 rounded-2xl border border-border bg-background p-6 shadow-sm">
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <label className="block space-y-2 md:col-span-2">
                            <span className={ROTULO}>Buscar (Nome/Ficha/Senha)</span>
                            <span className="relative block">
                                <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                                <input
                                    type="text"
                                    className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-10 pr-4 text-sm dark:border-gray-700 dark:bg-gray-800"
                                    placeholder="Ex: João Carlos..."
                                    value={busca}
                                    onChange={(e) => setBusca(e.target.value)}
                                />
                            </span>
                        </label>
                        <label className="block space-y-2">
                            <span className={ROTULO}>Agrupar por</span>
                            <select value={agrupamento} onChange={(e) => { setAgrupamento(e.target.value as Agrupamento); setOrdemResumo(null) }} className={CAMPO}>
                                <option value="nenhum">Não agrupar (analítico)</option>
                                <option value="empresa">Empresa</option>
                                <option value="tipo">Tipo de atendimento</option>
                                <option value="dia">Dia</option>
                            </select>
                        </label>
                        <div className="flex items-end">
                            <Button onClick={carregar} disabled={isFetching || !unidade} className="h-[42px] w-fit rounded-xl bg-blue-600 font-bold uppercase hover:bg-blue-700">
                                {isFetching ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Carregando" /> : "Carregar Dados"}
                            </Button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 border-t border-gray-100 pt-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-gray-800">
                        <div className="space-y-1">
                            <label htmlFor="periodo-agendamento" className={ROTULO}>Período do agendamento</label>
                            <select id="periodo-agendamento" value={dias} onChange={(e) => setDias(e.target.value as Dias)} className={CAMPO}>
                                <option value="hoje">Hoje</option>
                                <option value="ontem">Ontem</option>
                                <option value="semana">Últimos 7 dias</option>
                                <option value="quinzena">Últimos 15 dias</option>
                                <option value="mes">Últimos 30 dias</option>
                                <option value="proximos">Próximos 7 dias</option>
                                <option value="personalizado">Personalizado</option>
                            </select>
                            {dias === "personalizado" && (
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button variant="outline" className="h-9 w-fit rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm dark:border-gray-700 dark:bg-gray-800">
                                            <Calendar1 className="mr-2 h-4 w-4" />
                                            {range?.from
                                                ? `${format(range.from, "dd/MM/yyyy")}${range.to ? ` - ${format(range.to, "dd/MM/yyyy")}` : ""}`
                                                : "Selecionar período"}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0">
                                        <Calendar mode="range" selected={range} defaultMonth={range?.from} onSelect={setRange} numberOfMonths={2} />
                                    </PopoverContent>
                                </Popover>
                            )}
                        </div>
                        <label className="block space-y-1">
                            <span className={ROTULO}>Horário</span>
                            <select value={turno} onChange={(e) => setTurno(e.target.value as Turno)} className={CAMPO}>
                                <option value="dia">Todos</option>
                                <option value="manha">Manhã</option>
                                <option value="tarde">Tarde</option>
                            </select>
                        </label>
                        <FiltroMultiplo rotulo="Empresa" todos="Todas" opcoes={opcoes.empresas} valor={empresas} onChange={setEmpresas} />
                        <FiltroMultiplo rotulo="Tipo de atendimento" todos="Todos" opcoes={opcoes.tipos} valor={tipos} onChange={setTipos} />
                        <FiltroMultiplo rotulo="Situação" todos="Todas" opcoes={OPCOES_SITUACAO} valor={situacoes} onChange={setSituacoes} />
                    </div>
                </div>

                {/* INDICADORES */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-5">
                    <Cartao titulo="Total de Agendados" valor={total.agendados}>
                        <div>Compareceram: <span className="ml-1 font-bold text-emerald-600">{total.compareceram}</span></div>
                        <div>Faltas: <span className="ml-1 font-bold text-red-500">{total.faltas}</span></div>
                    </Cartao>
                    <Cartao titulo="% Comparecimento" valor={formatarPercentual(total.taxaComparecimento)} classe="text-emerald-500" />
                    <Cartao titulo="% Falta" valor={formatarPercentual(total.taxaFalta)} classe="text-red-500" />
                    <Cartao titulo="Pendentes" valor={total.pendentes}><div>Hoje e dias futuros, fora dos índices</div></Cartao>
                    <Cartao titulo="Cancelados / Remarcados" valor={total.cancelados}><div>Fora do total e dos índices</div></Cartao>
                </div>

                {/* TABELA */}
                <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-sm">
                    {error ? (
                        <p className="p-8 text-center text-sm text-red-500">Erro ao carregar dados.</p>
                    ) : !carregado ? (
                        <p className="p-8 text-center text-sm text-gray-500">Escolha o período e clique em Carregar Dados.</p>
                    ) : !linhas ? (
                        <p className="p-8 text-center text-sm text-gray-500">Carregando...</p>
                    ) : relatorio.linhas.length === 0 ? (
                        <p className="p-8 text-center text-sm text-gray-500">Nenhum agendamento encontrado.</p>
                    ) : resumo ? (
                        <TabelaResumo coluna={COLUNA_RESUMO[agrupamento]} linhas={resumo} total={total} ordem={ordemResumo} onOrdenar={ordenarResumo} />
                    ) : (
                        <>
                            <TabelaAnalitica linhas={relatorio.linhas.slice(0, limite)} ordem={ordem} onOrdenar={ordenar} />
                            <div className="flex items-center justify-center gap-3 border-t border-border p-3 text-xs text-gray-500">
                                Mostrando {Math.min(limite, relatorio.linhas.length)} de {relatorio.linhas.length}
                                {limite < relatorio.linhas.length && (
                                    <Button size="sm" variant="outline" onClick={() => setLimite((l) => l + LINHAS_POR_VEZ)}>Mostrar mais</Button>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    )
}

function Cartao({ titulo, valor, classe, children }: { titulo: string; valor: string | number; classe?: string; children?: React.ReactNode }) {
    return (
        <div className="rounded-2xl border border-border bg-background p-5">
            <p className="text-[10px] font-black uppercase text-muted-foreground">{titulo}</p>
            <div className={cn("mt-3 text-3xl font-black", classe)}>{valor}</div>
            {children && <div className="mt-2 space-y-1 text-xs">{children}</div>}
        </div>
    )
}
