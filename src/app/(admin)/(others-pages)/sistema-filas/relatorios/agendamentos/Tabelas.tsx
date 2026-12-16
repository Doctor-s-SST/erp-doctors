"use client"

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { formatarHorario } from "@/lib/agendamentos"
import { formatarPercentual } from "@/lib/indicadores-agendamento"
import { dataBr, ROTULO_SITUACAO, type LinhaRelatorio, type ResumoRelatorio, type SituacaoComparecimento } from "@/lib/relatorio-agendamentos"
import { cn } from "@/lib/utils"

export type ColunaOrdem = "horario" | "nome" | "tipo" | "chegada" | "situacao"
export type ColunaResumo = Exclude<keyof ResumoRelatorio, "chave">
export interface Ordem<C> { coluna: C; direcao: 1 | -1 }

const COLUNAS_RESUMO: [ColunaResumo, string][] = [
    ["agendados", "Agendados"],
    ["compareceram", "Compareceram"],
    ["faltas", "Faltas"],
    ["pendentes", "Pendentes"],
    ["cancelados", "Cancelados"],
    ["taxaComparecimento", "% Comparec."],
    ["taxaFalta", "% Falta"],
]

const COR_SITUACAO: Record<SituacaoComparecimento, string> = {
    compareceu: "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300",
    falta: "bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300",
    pendente: "bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
    cancelado: "bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300",
}

const TH = "px-6 py-4 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"

function CabecalhoOrdem<C extends string>({ coluna, texto, ordem, onOrdenar, direita }: {
    coluna: C
    texto: string
    ordem: Ordem<C> | null
    onOrdenar: (coluna: C) => void
    direita?: boolean
}) {
    const ativa = ordem?.coluna === coluna
    const Icone = !ativa ? ArrowUpDown : ordem.direcao === 1 ? ArrowUp : ArrowDown
    return (
        <th className={TH} aria-sort={!ativa ? undefined : ordem.direcao === 1 ? "ascending" : "descending"}>
            <button type="button" onClick={() => onOrdenar(coluna)} className={cn("flex items-center gap-2 whitespace-nowrap uppercase", direita && "ml-auto", ativa && "text-blue-600")}>
                {texto} <Icone className="h-3 w-3" />
            </button>
        </th>
    )
}

export function TabelaAnalitica({ linhas, ordem, onOrdenar }: {
    linhas: LinhaRelatorio[]
    ordem: Ordem<ColunaOrdem>
    onOrdenar: (coluna: ColunaOrdem) => void
}) {
    const th = (coluna: ColunaOrdem, texto: string) => <CabecalhoOrdem coluna={coluna} texto={texto} ordem={ordem} onOrdenar={onOrdenar} />

    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left">
                <thead>
                    <tr className="border-b bg-muted/30">
                        {th("horario", "Agendado")}
                        {th("nome", "Funcionário")}
                        {th("tipo", "Tipo")}
                        {th("chegada", "Chegada")}
                        {th("situacao", "Situação")}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                    {linhas.map((l) => (
                        <tr key={l.id}>
                            <td className="whitespace-nowrap px-6 py-4">
                                <div className="text-[14px] font-black text-blue-600">{formatarHorario(l.horario)}</div>
                                <div className="text-xs">{dataBr(l.data)}</div>
                            </td>
                            <td className="px-6 py-4">
                                <div className="text-sm font-bold">{l.nome}</div>
                                <div className="text-[11px] uppercase text-gray-500">{l.empresa}</div>
                            </td>
                            <td className="px-6 py-4 text-xs font-bold">{l.tipoRotulo}</td>
                            <td className="whitespace-nowrap px-6 py-4">
                                <div className="text-xs font-black">{l.chegada ?? "—"}</div>
                                {l.pontualidade && <div className="text-xs">{l.pontualidade}</div>}
                            </td>
                            <td className="px-6 py-4">
                                <span className={cn("whitespace-nowrap rounded px-2 py-1 text-xs font-black", COR_SITUACAO[l.situacao])}>{ROTULO_SITUACAO[l.situacao]}</span>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}

export function TabelaResumo({ coluna, linhas, total, ordem, onOrdenar }: {
    coluna: string
    linhas: ResumoRelatorio[]
    total: ResumoRelatorio
    ordem: Ordem<ColunaResumo> | null
    onOrdenar: (coluna: ColunaResumo) => void
}) {
    const celulas = (r: ResumoRelatorio) => (
        <>
            <td className="px-6 py-4 text-right text-[14px] font-black text-blue-600">{r.agendados}</td>
            <td className="px-6 py-4 text-right">{r.compareceram}</td>
            <td className="px-6 py-4 text-right">{r.faltas}</td>
            <td className="px-6 py-4 text-right">{r.pendentes}</td>
            <td className="px-6 py-4 text-right">{r.cancelados}</td>
            <td className="px-6 py-4 text-right font-black text-emerald-600">{formatarPercentual(r.taxaComparecimento)}</td>
            <td className="px-6 py-4 text-right font-black text-red-500">{formatarPercentual(r.taxaFalta)}</td>
        </>
    )
    return (
        <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums">
                <thead>
                    <tr className="border-b bg-muted/30">
                        <CabecalhoOrdem coluna="rotulo" texto={coluna} ordem={ordem} onOrdenar={onOrdenar} />
                        {COLUNAS_RESUMO.map(([chave, texto]) => (
                            <CabecalhoOrdem key={chave} coluna={chave} texto={texto} ordem={ordem} onOrdenar={onOrdenar} direita />
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                    {linhas.map((r) => (
                        <tr key={r.chave}>
                            <td className="px-6 py-4 text-sm font-bold">{r.rotulo}</td>
                            {celulas(r)}
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr className="border-t-2 border-border bg-muted/30 font-black">
                        <td className="px-6 py-4 uppercase">Total</td>
                        {celulas(total)}
                    </tr>
                </tfoot>
            </table>
        </div>
    )
}
