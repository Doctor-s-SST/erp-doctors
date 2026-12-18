/**
 * Modelo de cobrança do SIGA por cliente (proposta comercial de 26/11/2026):
 * planos Essencial, Plus e UP, contratados como Combo (Filas + ASO) ou
 * Individual (só Filas ou só ASO), com franquias mensais e excedentes.
 * Cálculo puro, sem acesso ao banco: o consumo vem de lib/consumo-siga.ts.
 */

export type Modalidade = "combo" | "filas" | "aso"
export type Plano = "essencial" | "plus" | "up"
export type ItemCobrado = "logins" | "senhas" | "asos" | "paineis" | "unidades"

interface DefinicaoPlano {
    nome: string
    /** Mensalidade: Combo ou Individual (um dos módulos). */
    mensal: { combo: number; individual: number }
    franquia: Record<ItemCobrado, number>
    /** Valor de cada unidade acima da franquia. */
    excedente: Record<ItemCobrado, number>
}

export const PLANOS: Record<Plano, DefinicaoPlano> = {
    essencial: {
        nome: "Essencial",
        mensal: { combo: 1500, individual: 1000 },
        franquia: { logins: 15, senhas: 1000, asos: 1000, paineis: 1, unidades: 1 },
        excedente: { logins: 15, senhas: 2, asos: 2, paineis: 100, unidades: 500 },
    },
    plus: {
        nome: "Plus",
        mensal: { combo: 2500, individual: 1800 },
        franquia: { logins: 40, senhas: 3000, asos: 3000, paineis: 3, unidades: 1 },
        excedente: { logins: 12, senhas: 1.5, asos: 1.5, paineis: 100, unidades: 500 },
    },
    up: {
        nome: "UP",
        mensal: { combo: 4000, individual: 2500 },
        franquia: { logins: 100, senhas: 6000, asos: 6000, paineis: 5, unidades: 1 },
        excedente: { logins: 10, senhas: 1, asos: 1, paineis: 100, unidades: 500 },
    },
}

export const MODALIDADES: Record<Modalidade, string> = {
    combo: "Combo (Filas + ASO)",
    filas: "Individual – Gestão de Filas",
    aso: "Individual – Gestão de ASO",
}

/** Implantação: pagamento único, na assinatura. */
export const IMPLANTACAO = { combo: 2600, individual: 1500 }

export const ROTULO_ITEM: Record<ItemCobrado, string> = {
    logins: "Usuários (logins)",
    senhas: "Senhas",
    asos: "Envios de ASO",
    paineis: "Painéis",
    unidades: "Unidades",
}

export interface ContratoSiga {
    id: string | null
    cliente: string
    modalidade: Modalidade
    plano: Plano
    inicio: string | null
    /** Painéis instalados, informados no contrato (o sistema não mede os painéis). */
    paineis_em_uso: number | null
    /** Mensalidade negociada; nula = tabela do plano. */
    valor_mensal: number | null
}

export interface TotaisConsumo {
    logins: number
    senhas: number
    asos: number
    unidades: number
}

export interface LinhaFatura {
    item: ItemCobrado
    nome: string
    /** null = não medido (painéis sem quantidade informada). */
    usado: number | null
    franquia: number
    excedente: number
    valorUnitario: number
    valor: number
    /** Fora do módulo contratado (plano Individual): não entra na cobrança. */
    foraDoModulo: boolean
}

export interface Fatura {
    mensalidade: number
    linhas: LinhaFatura[]
    excedentes: number
    total: number
}

export function mensalidadeDoPlano(c: Pick<ContratoSiga, "modalidade" | "plano" | "valor_mensal">): number {
    if (c.valor_mensal != null) return c.valor_mensal
    const p = PLANOS[c.plano]
    return c.modalidade === "combo" ? p.mensal.combo : p.mensal.individual
}

/** No Individual conta só a franquia do módulo contratado. */
export function itemForaDoModulo(item: ItemCobrado, modalidade: Modalidade): boolean {
    return (item === "senhas" && modalidade === "aso") || (item === "asos" && modalidade === "filas")
}

export function calcularFatura(contrato: ContratoSiga, totais: TotaisConsumo): Fatura {
    const plano = PLANOS[contrato.plano]
    const usados: Record<ItemCobrado, number | null> = {
        logins: totais.logins,
        senhas: totais.senhas,
        asos: totais.asos,
        paineis: contrato.paineis_em_uso,
        unidades: totais.unidades,
    }

    const linhas = (Object.keys(ROTULO_ITEM) as ItemCobrado[]).map((item): LinhaFatura => {
        const usado = usados[item]
        const foraDoModulo = itemForaDoModulo(item, contrato.modalidade)
        const excedente = usado == null || foraDoModulo ? 0 : Math.max(0, usado - plano.franquia[item])
        return {
            item,
            nome: ROTULO_ITEM[item],
            usado,
            franquia: plano.franquia[item],
            excedente,
            valorUnitario: plano.excedente[item],
            valor: arredondar(excedente * plano.excedente[item]),
            foraDoModulo,
        }
    })

    const mensalidade = mensalidadeDoPlano(contrato)
    const excedentes = arredondar(linhas.reduce((t, l) => t + l.valor, 0))
    return { mensalidade, linhas, excedentes, total: arredondar(mensalidade + excedentes) }
}

/** Ritmo do mês até hoje levado ao mês inteiro (só para o mês corrente). */
export function projetarNoMes(valor: number, diasDecorridos: number, diasNoMes: number): number {
    if (diasDecorridos <= 0 || diasDecorridos >= diasNoMes) return valor
    return Math.round((valor / diasDecorridos) * diasNoMes)
}

/** Plano de menor custo (mensalidade + excedentes) para o consumo, na mesma modalidade. */
export function planoMaisBarato(modalidade: Modalidade, totais: TotaisConsumo, paineis: number | null): Plano {
    const custo = (plano: Plano) =>
        calcularFatura({ id: null, cliente: "", modalidade, plano, inicio: null, paineis_em_uso: paineis, valor_mensal: null }, totais).total
    return (Object.keys(PLANOS) as Plano[]).reduce((melhor, p) => (custo(p) < custo(melhor) ? p : melhor))
}

const arredondar = (v: number) => Math.round(v * 100) / 100

export const formatarReais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
