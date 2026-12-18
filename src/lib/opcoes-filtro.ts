export interface OpcaoFiltro {
    valor: string
    rotulo: string
}

type Par<T> = (linha: T) => [valor: string, rotulo: string]

function distintas<T>(linhas: T[], par: Par<T>): OpcaoFiltro[] {
    return [...new Map(linhas.map(par))]
        .map(([valor, rotulo]) => ({ valor, rotulo }))
        .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"))
}

/**
 * Opções de um filtro dos relatórios. `restantes` são as linhas que passam nos
 * outros filtros (sem o próprio): em Falta, só empresas com falta. Se nada do que
 * está marcado sobrou, inclui o marcado: é o que deixa o relatório vazio.
 */
export function opcoesFiltro<T>(restantes: T[], todas: T[], marcadas: string[], par: Par<T>): OpcaoFiltro[] {
    const opcoes = distintas(restantes, par)
    if (!marcadas.length || opcoes.some((o) => marcadas.includes(o.valor))) return opcoes
    return [...distintas(todas, par).filter((o) => marcadas.includes(o.valor)), ...opcoes]
}
