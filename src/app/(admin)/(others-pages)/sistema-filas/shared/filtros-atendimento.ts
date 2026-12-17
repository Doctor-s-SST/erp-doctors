/** Filtros dos relatórios de atendimento (geral e pendências de exames). */

import { atendimentoPertenceAoGrupo, normalizarEspecialidade, type GrupoRegra } from "@/lib/grupos-especialidades";
import { opcoesFiltro, type OpcaoFiltro } from "@/lib/opcoes-filtro";

interface Atendimento {
    cabecalho?: {
        nome?: string | null;
        senha?: string | null;
        acionamento?: string | null;
        empresa?: string | null;
        tipo_exame?: string | null;
        encaixe?: boolean | null;
    } | null;
    especialidades?: string[] | null;
}

/** Lista vazia = todos. */
export interface SelecaoAtendimento {
    empresas: string[];
    tipos: string[];
    senhas: string[];
    /** Ids dos grupos: entra quem pertence a pelo menos um. */
    grupos: string[];
}

export const SELECAO_VAZIA: SelecaoAtendimento = { empresas: [], tipos: [], senhas: [], grupos: [] };

export const OPCOES_SENHA: OpcaoFiltro[] = [
    { valor: "normal", rotulo: "Normal" },
    { valor: "preferencial", rotulo: "Preferencial" },
    { valor: "encaixe", rotulo: "Encaixe" },
];

interface FiltrosTexto {
    buscaNome: string;
    horaInicio: string;
    horaFim: string;
}

const empresaDe = (a: Atendimento) => a.cabecalho?.empresa?.trim() || "Sem empresa";
const tipoDe = (a: Atendimento) => a.cabecalho?.tipo_exame?.trim() || "Sem tipo";

function atendeSenha(a: Atendimento, tipo: string): boolean {
    if (tipo === "encaixe") return a.cabecalho?.encaixe === true;
    return (a.cabecalho?.senha || "").startsWith(tipo === "normal" ? "N" : "P");
}

export function filtrarAtendimentos<T extends Atendimento>(itens: T[], filtros: FiltrosTexto, selecao: SelecaoAtendimento, grupos: GrupoRegra[]): T[] {
    const busca = filtros.buscaNome.toLowerCase();
    const escolhidos = grupos.filter(g => selecao.grupos.includes(String(g.id)));

    return itens.filter(item => {
        const hora = item.cabecalho?.acionamento?.split(" ")[1]?.substring(0, 5);
        if (hora && (hora < filtros.horaInicio || hora > filtros.horaFim)) return false;
        if (selecao.empresas.length && !selecao.empresas.includes(empresaDe(item))) return false;
        if (selecao.tipos.length && !selecao.tipos.includes(tipoDe(item))) return false;
        if (selecao.senhas.length && !selecao.senhas.some(tipo => atendeSenha(item, tipo))) return false;
        if (escolhidos.length) {
            const especialidades = (item.especialidades || []).map(normalizarEspecialidade);
            if (!escolhidos.some(g => atendimentoPertenceAoGrupo(g, especialidades))) return false;
        }
        return (item.cabecalho?.nome || "").toLowerCase().includes(busca)
            || (item.cabecalho?.senha || "").toLowerCase().includes(busca);
    });
}

/** Empresas e tipos que existem nos demais filtros. */
export function opcoesAtendimento(itens: Atendimento[], filtros: FiltrosTexto, selecao: SelecaoAtendimento, grupos: GrupoRegra[]) {
    const sem = (campo: "empresas" | "tipos") => filtrarAtendimentos(itens, filtros, { ...selecao, [campo]: [] }, grupos);
    return {
        empresas: opcoesFiltro(sem("empresas"), itens, selecao.empresas, a => [empresaDe(a), empresaDe(a)]),
        tipos: opcoesFiltro(sem("tipos"), itens, selecao.tipos, a => [tipoDe(a), tipoDe(a)]),
    };
}

/** Ao carregar outros dados, desmarca empresas e tipos que não existem neles. */
export function manterExistentes(selecao: SelecaoAtendimento, itens: Atendimento[]): SelecaoAtendimento {
    const empresas = new Set(itens.map(empresaDe));
    const tipos = new Set(itens.map(tipoDe));
    return { ...selecao, empresas: selecao.empresas.filter(e => empresas.has(e)), tipos: selecao.tipos.filter(t => tipos.has(t)) };
}
