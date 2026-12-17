/** Excel do relatório de agendamentos: analítico e resumos por empresa, tipo e dia. */

import * as XLSX from "xlsx-js-style"
import { formatarHorario } from "@/lib/agendamentos"
import { dataBr, ROTULO_SITUACAO, type LinhaRelatorio, type ResumoRelatorio } from "@/lib/relatorio-agendamentos"

type Celula = string | number

const COR_TITULO = "009688"
const BORDA = { style: "thin", color: { rgb: "D1D5DB" } }

export interface DadosExcelAgendamentos {
    linhas: LinhaRelatorio[]
    total: ResumoRelatorio
    porEmpresa: ResumoRelatorio[]
    porTipo: ResumoRelatorio[]
    porDia: ResumoRelatorio[]
    inicio: string
    fim: string
}

/** `percentuais`: índices das colunas em %. */
export function montarAba(titulo: string, cabecalho: string[], linhas: Celula[][], larguras: number[], percentuais: number[] = []): XLSX.WorkSheet {
    const ws = XLSX.utils.aoa_to_sheet([[titulo], cabecalho, ...linhas])
    const ultima = cabecalho.length - 1
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: ultima } }]
    ws["!rows"] = [{ hpt: 30 }, { hpt: 22 }]
    ws["!cols"] = larguras.map((wch) => ({ wch }))
    ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 1, c: 0 }, e: { r: linhas.length + 1, c: ultima } }) }

    for (let r = 0; r < linhas.length + 2; r++) {
        for (let c = 0; c <= ultima; c++) {
            const celula = ws[XLSX.utils.encode_cell({ r, c })]
            if (!celula) continue
            celula.s = {
                border: { top: BORDA, bottom: BORDA, left: BORDA, right: BORDA },
                ...(r < 2 && {
                    font: { bold: true, sz: r === 0 ? 14 : 11, color: { rgb: "FFFFFF" } },
                    fill: { fgColor: { rgb: COR_TITULO } },
                    alignment: { horizontal: "center", vertical: "center" },
                }),
            }
            if (r > 1 && percentuais.includes(c) && typeof celula.v === "number") celula.z = "0.0%"
        }
    }
    return ws
}

export function montarExcelAgendamentos({ linhas, total, porEmpresa, porTipo, porDia, inicio, fim }: DadosExcelAgendamentos): XLSX.WorkBook {
    const periodo = inicio === fim ? dataBr(inicio) : `${dataBr(inicio)} a ${dataBr(fim)}`
    const wb = XLSX.utils.book_new()

    XLSX.utils.book_append_sheet(wb, montarAba(
        `AGENDAMENTOS E COMPARECIMENTO · ${periodo}`,
        ["Data", "Horário", "Empresa", "Cód. empresa", "Funcionário", "Cód. funcionário", "Tipo de atendimento", "Seq. ficha", "Situação", "Senha", "Chegada", "Diferença (min)", "Pontualidade"],
        linhas.map((l) => [
            dataBr(l.data), l.horario ? formatarHorario(l.horario) : "", l.empresa, l.codigoEmpresa, l.nome, l.codigoFuncionario, l.tipoRotulo,
            l.sequencial ?? "", ROTULO_SITUACAO[l.situacao], l.senha ?? "", l.chegada ?? "", l.diferencaMin ?? "", l.pontualidade ?? "",
        ]),
        [12, 10, 45, 13, 38, 16, 22, 13, 22, 10, 10, 15, 14],
    ), "Analítico")

    const resumo = (nome: string, coluna: string, grupos: ResumoRelatorio[]) =>
        XLSX.utils.book_append_sheet(wb, montarAba(
            `${nome.toUpperCase()} · ${periodo}`,
            [coluna, "Agendados", "Compareceram", "Faltas", "Pendentes", "Cancelados / remarcados", "% Comparecimento", "% Falta"],
            [...grupos, total].map((r) => [
                r.rotulo, r.agendados, r.compareceram, r.faltas, r.pendentes, r.cancelados, r.taxaComparecimento ?? "", r.taxaFalta ?? "",
            ]),
            [45, 12, 15, 10, 12, 24, 18, 10],
            [6, 7],
        ), nome)

    resumo("Por empresa", "Empresa", porEmpresa)
    resumo("Por tipo", "Tipo de atendimento", porTipo)
    resumo("Por dia", "Data", porDia)
    return wb
}

export function exportarRelatorioAgendamentos(dados: DadosExcelAgendamentos) {
    XLSX.writeFile(montarExcelAgendamentos(dados), `relatorio_agendamentos_${dados.inicio}_${dados.fim}.xlsx`)
}
