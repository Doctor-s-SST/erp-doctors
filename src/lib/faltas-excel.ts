/** Excel "Relatório Analítico de Faltas": baixado na tela e anexado ao e-mail da empresa. */

import * as XLSX from "xlsx-js-style"
import { formatarHorario } from "@/lib/agendamentos"
import { periodoBr } from "@/lib/faltas-email"
import { dataBr, type LinhaRelatorio } from "@/lib/relatorio-agendamentos"
import { montarAba } from "@/lib/relatorio-agendamentos-excel"

export type LinhaFalta = Pick<LinhaRelatorio, "data" | "horario" | "empresa" | "codigoEmpresa" | "nome" | "codigoFuncionario" | "tipoRotulo">

export function montarExcelFaltas(faltas: LinhaFalta[], inicio: string, fim: string): XLSX.WorkBook {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, montarAba(
        `RELATÓRIO ANALÍTICO DE FALTAS · ${periodoBr(inicio, fim)} · ${faltas.length} falta${faltas.length === 1 ? "" : "s"}`,
        ["Data", "Horário", "Empresa", "Cód. empresa", "Funcionário", "Cód. funcionário", "Tipo de atendimento", "Situação"],
        faltas.map((f) => [
            dataBr(f.data), f.horario ? formatarHorario(f.horario) : "", f.empresa, f.codigoEmpresa, f.nome, f.codigoFuncionario, f.tipoRotulo, "Não compareceu",
        ]),
        [12, 10, 45, 13, 38, 16, 22, 16],
    ), "Faltas")
    return wb
}

export function nomeArquivoFaltas(inicio: string, fim: string, codigoEmpresa?: string): string {
    return `relatorio_faltas_${codigoEmpresa ? `${codigoEmpresa.replace(/\W/g, "")}_` : ""}${inicio}_${fim}.xlsx`
}

export function baixarExcelFaltas(faltas: LinhaFalta[], inicio: string, fim: string, codigoEmpresa?: string) {
    XLSX.writeFile(montarExcelFaltas(faltas, inicio, fim), nomeArquivoFaltas(inicio, fim, codigoEmpresa))
}

export function excelFaltasBase64(faltas: LinhaFalta[], inicio: string, fim: string): string {
    return XLSX.write(montarExcelFaltas(faltas, inicio, fim), { type: "base64", bookType: "xlsx" })
}
