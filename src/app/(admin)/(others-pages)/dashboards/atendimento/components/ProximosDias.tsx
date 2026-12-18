"use client"

/**
 * Dashboard > Agendamentos > Próximos dias: taxa de ocupação da agenda de hoje
 * até 4 dias úteis à frente. Respeita o turno, mas não o período do dashboard.
 */

import { useQuery } from "@tanstack/react-query"
import { RefreshCcw } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { carregarAgendaFutura, type OcupacaoDia } from "@/lib/agenda-vagas"
import { hojeSaoPaulo } from "@/lib/agendamentos"
import { formatarPercentual } from "@/lib/indicadores-agendamento"
import { periodoComTurno, type Turno } from "@/lib/turno"

const DIA_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]

export function ProximosDias({ unidadeId, turno }: { unidadeId: string; turno: Turno }) {
    const { data: dias, isFetching, error } = useQuery({
        queryKey: ["agenda-futura", unidadeId, turno, hojeSaoPaulo()],
        queryFn: () => carregarAgendaFutura(unidadeId, turno),
        enabled: !!unidadeId,
        placeholderData: (anterior) => anterior,
        staleTime: 5 * 60 * 1000,
    })

    return (
        <Card className="gap-0 py-0 ring-slate-400 dark:bg-gray-900 dark:ring-gray-600">
            <CardHeader className="border-b px-3 py-2 [.border-b]:pb-2 dark:border-gray-800">
                <CardTitle className="flex items-center gap-2 text-sm font-black uppercase text-gray-600 dark:text-gray-100">
                    {periodoComTurno("Próximos dias · taxa de ocupação", turno)}
                    {isFetching && <RefreshCcw className="h-3.5 w-3.5 animate-spin text-emerald-500" />}
                </CardTitle>
                <p className="text-[11px] text-gray-500">
                    Hoje e os 4 próximos dias úteis, conforme a última sincronização com o SOC (a cada 30 minutos, das 7h às 17h30). Não muda com o período escolhido acima.
                </p>
            </CardHeader>
            <CardContent className="p-3">
                {error ? (
                    <p className="p-4 text-center text-sm text-red-500">Não foi possível carregar os próximos dias.</p>
                ) : !dias ? (
                    <p className="p-4 text-center text-xs text-gray-500">Carregando...</p>
                ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        {dias.map((d, i) => <Dia key={d.data} dia={d} hoje={i === 0 && d.data === hojeSaoPaulo()} />)}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

function Dia({ dia, hoje }: { dia: OcupacaoDia; hoje: boolean }) {
    const [, mes, numero] = dia.data.split("-")
    const diaSemana = DIA_SEMANA[new Date(`${dia.data}T12:00:00Z`).getUTCDay()]

    return (
        <div className="rounded-lg border border-slate-400 p-3 dark:border-gray-600">
            <div className="flex items-baseline justify-between text-[11px] text-gray-500">
                <p className="font-black uppercase">{hoje ? "Hoje" : diaSemana}</p>
                <p className="tabular-nums">{numero}/{mes}</p>
            </div>
            <p className="mt-1 text-2xl font-black tabular-nums text-gray-900 dark:text-white">{formatarPercentual(dia.taxa)}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${Math.min(100, (dia.taxa ?? 0) * 100)}%` }} />
            </div>
            <p className="mt-2 text-[11px] text-gray-600 dark:text-gray-300">
                {dia.capacidade === 0 ? (
                    "Sem agendados e sem horários livres no SOC"
                ) : (
                    <>
                        <b>{dia.ocupadas - dia.reservados}</b> agendados
                        {dia.reservados > 0 && <> + <b>{dia.reservados}</b> reservados</>}
                        {dia.capacidade === null
                            ? " · sem consulta de vagas"
                            : <> de <b>{dia.capacidade}</b> · {dia.livres === 0 ? <b>agenda cheia</b> : <><b>{dia.livres}</b> livres</>}</>}
                    </>
                )}
            </p>
        </div>
    )
}
