/**
 * Modelos dos e-mails enviados às empresas: textos padrão, variáveis, assinatura
 * e conversão para HTML. Usado na tela Configurações > E-mails, na prévia e nas
 * rotas de envio, para todos saírem iguais. Ver docs/emails.md.
 */

export const MAX_ASSUNTO = 200
export const MAX_MENSAGEM = 5000
export const MAX_ASSINATURA = 2000

export type IdModelo = "faltas" | "aso_envio" | "aso_pendencia"

export interface TextoEmail {
    assunto: string
    mensagem: string
}

export interface ModeloEmail extends TextoEmail {
    id: IdModelo
    nome: string
    descricao: string
    variaveis: { chave: string; descricao: string; exemplo: string }[]
    /** Usada enquanto a unidade não salva a assinatura corporativa. */
    assinatura: string
}

const ASSINATURA_ASO = `**Departamento de ASO**
**Doctor’s Saúde e Segurança no Trabalho**`

/** Os textos de ASO são os mesmos do fluxo altera_socged_asos. */
export const MODELOS_EMAIL: ModeloEmail[] = [
    {
        id: "faltas",
        nome: "Relatório de faltas",
        descricao: "Enviado às empresas em Relatórios > Agendamentos, com o Excel de faltas.",
        variaveis: [
            { chave: "{empresa}", descricao: "nome da empresa", exemplo: "Empresa Exemplo Ltda" },
            { chave: "{periodo}", descricao: "período do relatório", exemplo: "01/12/2026 a 15/12/2026" },
            { chave: "{quantidade}", descricao: "total de faltas", exemplo: "3" },
        ],
        assunto: "Relatório de faltas em agendamentos - {empresa} - {periodo}",
        mensagem: `Prezado(a) cliente,

Encaminhamos, em anexo, o Relatório Analítico de Faltas da empresa {empresa}, referente ao período {periodo}.

Total de faltas no período: {quantidade}.

Informamos que os horários reservados e não utilizados estão sujeitos à cobrança por não comparecimento.

Em caso de dúvidas, estamos à disposição.

Atenciosamente,`,
        assinatura: "",
    },
    {
        id: "aso_envio",
        nome: "Envio de ASO",
        descricao: "Enviado em Assinatura e Envio, com o ASO assinado.",
        variaveis: [
            { chave: "{documento}", descricao: "nome do documento no SOCGED", exemplo: "ASO Maria da Silva" },
            { chave: "{funcionario}", descricao: "nome do funcionário", exemplo: "Maria da Silva" },
            { chave: "{contato}", descricao: "e-mail para contato do ASO, em Integrações", exemplo: "contato@empresa.com.br" },
        ],
        assunto: "ASO - {documento}",
        mensagem: `Prezado(a) cliente,

Encaminhamos, em anexo, o **ASO – Atestado de Saúde Ocupacional** do(a) funcionário(a).

A autenticidade da assinatura eletrônica do documento pode ser verificada por meio da ferramenta oficial do **ITI – Instituto Nacional de Tecnologia da Informação**, através do site https://validar.iti.gov.br/.

O ASO também está disponível para consulta e acesso diretamente pelo **sistema SOC**, utilizando seu login e senha:

https://sistema.soc.com.br/WebSoc/

Em caso de dificuldades com seu acesso ou login, nossa equipe poderá auxiliá-lo(a) pelo e-mail {contato}

**Esta é uma mensagem automática. Por favor, não responda a este e-mail.**

Atenciosamente,`,
        assinatura: ASSINATURA_ASO,
    },
    {
        id: "aso_pendencia",
        nome: "Pendência de exame",
        descricao: "Enviado em Assinatura e Envio, quando o ASO tem pendência.",
        variaveis: [
            { chave: "{funcionario}", descricao: "nome do funcionário", exemplo: "Maria da Silva" },
            { chave: "{justificativa}", descricao: "motivo da pendência", exemplo: "Audiometria não realizada" },
            { chave: "{contato}", descricao: "e-mail para contato do ASO, em Integrações", exemplo: "contato@empresa.com.br" },
        ],
        assunto: "Pendência de Exame - {funcionario}",
        mensagem: `Prezado(a) cliente,

O funcionário(a) {funcionario} possui pendência na realização de exames, pelo seguinte motivo:

{justificativa}

Em caso de dúvidas, favor contatar: {contato}

Esta é uma mensagem automática. Por favor, não responda a este e-mail.

Atenciosamente,`,
        assinatura: ASSINATURA_ASO,
    },
]

const modeloPadrao = (id: IdModelo) => MODELOS_EMAIL.find((m) => m.id === id)!

/** Retorno de get_modelos_email. */
export interface ModelosSalvos {
    modelos?: Partial<Record<string, TextoEmail>> | null
    assinatura_texto?: string | null
    assinatura_imagem_url?: string | null
    contato_aso?: string | null
}

export interface Assinatura {
    texto: string
    imagemUrl: string
}

export function textoDoModelo(id: IdModelo, salvos?: ModelosSalvos | null): TextoEmail {
    const { assunto, mensagem } = salvos?.modelos?.[id] ?? modeloPadrao(id)
    return { assunto, mensagem }
}

export function assinaturaDoModelo(id: IdModelo, salvos?: ModelosSalvos | null): Assinatura {
    const texto = salvos?.assinatura_texto?.trim() ?? ""
    const imagemUrl = salvos?.assinatura_imagem_url?.trim() ?? ""
    return texto || imagemUrl ? { texto, imagemUrl } : { texto: modeloPadrao(id).assinatura, imagemUrl: "" }
}

/** Troca {variavel} pelos valores; o que não estiver em `valores` fica como está. */
export function trocarVariaveis(texto: string, valores: Record<string, string>): string {
    return texto.replace(/\{[a-z]+\}/g, (v) => valores[v] ?? v)
}

const escapar = (texto: string) => texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const LINK = /(https?:\/\/[^\s<*]*[^\s<*.,;:!?)])|([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g
const ESTILO_LINK = "color:#0000FF;text-decoration:underline;"

/** Parágrafos, **negrito** e links; nada do que foi digitado vira marcação HTML. */
function textoEmHtml(texto: string): string {
    return escapar(texto.trim())
        .replace(LINK, (achado, url) => `<a href="${url ? achado : `mailto:${achado}`}" style="${ESTILO_LINK}">${achado}</a>`)
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .split(/\r?\n\s*\r?\n/)
        .map((p) => `<p style="margin:0 0 16px 0;">${p.replace(/\r?\n/g, "<br>")}</p>`)
        .join("")
}

export function emailEmHtml(mensagem: string, assinatura: Assinatura): string {
    const imagem = /^https?:\/\//i.test(assinatura.imagemUrl)
        ? `<p style="margin:0;"><img src="${escapar(assinatura.imagemUrl)}" alt="" style="max-width:480px;height:auto;border:0;"></p>`
        : ""
    return `<html><head><meta charset="UTF-8"></head><body style="margin:0;padding:20px;font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.5;color:#000000;background:#ffffff;">${textoEmHtml(mensagem)}${assinatura.texto.trim() ? textoEmHtml(assinatura.texto) : ""}${imagem}</body></html>`
}

/**
 * Textos de ASO para o altera_socged_asos, que troca as demais variáveis. Só vão
 * os da unidade que personalizou o modelo ou salvou assinatura; sem eles, o fluxo
 * usa o texto que já tem. Modelo que cita {contato} sem o e-mail em Integrações
 * também fica de fora.
 */
export function emailsDeAso(salvos: ModelosSalvos | null): Partial<Record<IdModelo, { assunto: string; html: string }>> {
    const temAssinatura = !!(salvos?.assinatura_texto?.trim() || salvos?.assinatura_imagem_url?.trim())
    const ids: IdModelo[] = ["aso_envio", "aso_pendencia"]
    return Object.fromEntries(ids.flatMap((id) => {
        if (!temAssinatura && !salvos?.modelos?.[id]) return []
        const { assunto, mensagem } = textoDoModelo(id, salvos)
        const contato = salvos?.contato_aso?.trim()
        if (!contato && (assunto + mensagem).includes("{contato}")) return []
        const valores: Record<string, string> = contato ? { "{contato}": contato } : {}
        return [[id, { assunto: trocarVariaveis(assunto, valores), html: emailEmHtml(trocarVariaveis(mensagem, valores), assinaturaDoModelo(id, salvos)) }]]
    }))
}
