"use client"

import { useRef } from "react"
import { Printer } from "lucide-react"
import { useReactToPrint } from "react-to-print"
import { Button } from "@/components/ui/button"
import { formatarHorario } from "@/lib/agendamentos"
import { formatarPercentual } from "@/lib/indicadores-agendamento"
import { dataBr, ROTULO_SITUACAO, type LinhaRelatorio, type ResumoRelatorio } from "@/lib/relatorio-agendamentos"

/** Impressão da lista analítica ou, quando agrupado, do resumo na tela. */
export function ImprimirAgendamentos({ titulo, logo, linhas, resumo, coluna, total, desabilitado }: {
    titulo: string
    logo: string
    linhas: LinhaRelatorio[]
    resumo: ResumoRelatorio[] | null
    coluna: string
    total: ResumoRelatorio
    desabilitado: boolean
}) {
    const conteudo = useRef<HTMLDivElement>(null)
    const imprimir = useReactToPrint({ contentRef: conteudo, documentTitle: "Relatorio_Agendamentos" })

    const cabecalho = resumo
        ? [coluna, "Agendados", "Compareceram", "Faltas", "Pendentes", "Cancelados", "% Comparec.", "% Falta"]
        : ["Data", "Horário", "Funcionário", "Empresa", "Tipo", "Situação", "Chegada"]
    const corpo: { chave: string; celulas: (string | number)[] }[] = resumo
        ? [...resumo, total].map((r) => ({
            chave: r.chave,
            celulas: [r.rotulo, r.agendados, r.compareceram, r.faltas, r.pendentes, r.cancelados, formatarPercentual(r.taxaComparecimento), formatarPercentual(r.taxaFalta)],
        }))
        : linhas.map((l) => ({
            chave: l.id,
            celulas: [dataBr(l.data), formatarHorario(l.horario), l.nome, l.empresa, l.tipoRotulo, ROTULO_SITUACAO[l.situacao], l.chegada ?? "—"],
        }))

    return (
        <>
            <Button onClick={() => imprimir()} disabled={desabilitado} className="gap-2 bg-orange-600 py-4 text-[12px] text-white hover:bg-orange-700 disabled:opacity-70">
                <Printer className="h-4 w-4" /> Imprimir
            </Button>
            <div className="hidden">
                <div ref={conteudo} className="bg-white p-8 text-black">
                    <div className="mb-4 flex items-center justify-between border-b border-gray-400 pb-3">
                        <div>
                            <h1 className="text-lg font-black uppercase">{titulo}</h1>
                            <p className="text-xs">
                                {total.agendados} agendados · {total.compareceram} compareceram ({formatarPercentual(total.taxaComparecimento)}) · {total.faltas} faltas ({formatarPercentual(total.taxaFalta)}) · {total.pendentes} pendentes · {total.cancelados} cancelados / remarcados
                            </p>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element -- impressão: a imagem precisa estar carregada fora da tela */}
                        {logo && <img src={logo} alt="" className="max-h-12" />}
                    </div>
                    <table className="w-full border-collapse text-[10px]">
                        <thead>
                            <tr>{cabecalho.map((c) => <th key={c} className="border border-gray-400 p-1 text-left">{c}</th>)}</tr>
                        </thead>
                        <tbody>
                            {corpo.map((linha) => (
                                <tr key={linha.chave} className="break-inside-avoid">
                                    {linha.celulas.map((c, i) => <td key={cabecalho[i]} className="border border-gray-300 p-1">{c}</td>)}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </>
    )
}
