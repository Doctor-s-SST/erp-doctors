/**
 * E-mail de faltas às empresas (Relatórios > Agendamentos). Uma empresa por
 * chamada: a tela percorre a lista, porque o SOC não aceita consultas em paralelo.
 *
 * - destinatarios: contatos da empresa no SOC, no perfil definido em Integrações.
 * - enviar: confere as faltas no banco, gera o Excel, grava o histórico e envia.
 */

import { NextRequest, NextResponse } from "next/server"
import { hojeSaoPaulo, rotuloTipoCompromisso } from "@/lib/agendamentos"
import { getAuthSession, type AuthContext } from "@/lib/api-auth"
import { emailValido, MAX_DESTINATARIOS, PERFIS_ENVIO_FALTAS, valoresFaltas } from "@/lib/faltas-email"
import { excelFaltasBase64, nomeArquivoFaltas } from "@/lib/faltas-excel"
import { paginar } from "@/lib/indicadores-agendamento"
import { lerModelosEmail } from "@/lib/ler-modelos-email"
import { assinaturaDoModelo, emailEmHtml, MAX_ASSUNTO, MAX_MENSAGEM, trocarVariaveis } from "@/lib/modelos-email"
import { chamarN8n, repassarN8n } from "@/lib/n8n"
import { createClient } from "@/lib/server-supabase"

const URL_FLUXO = () => process.env.N8N_WEBHOOK_FALTAS_EMAIL_URL

const recusar = (error: string, status: number) => NextResponse.json({ error }, { status })

const DATA = /^\d{4}-\d{2}-\d{2}$/
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "")
const textos = (v: unknown) => (Array.isArray(v) ? v.map(texto).filter(Boolean) : [])

interface FaltaBanco {
    id: string
    data: string
    horario: string | null
    nome_empresa: string | null
    codigo_funcionario: string
    nome: string | null
    tipo_compromisso: number | null
}

export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthSession()
        if (!auth.authorized) return auth.response
        if (!PERFIS_ENVIO_FALTAS.includes(auth.profile?.role ?? "")) return recusar("Seu perfil não pode enviar e-mail de faltas.", 403)
        if (!URL_FLUXO()) return recusar("Envio de faltas não configurado no servidor.", 503)

        const corpo = await req.json().catch(() => null)
        const codigoEmpresa = texto(corpo?.codigoEmpresa)
        if (!/^\d+$/.test(codigoEmpresa)) return recusar("Empresa não informada.", 400)

        if (corpo.acao === "destinatarios") {
            return await repassarN8n(await chamarN8n(URL_FLUXO(), { acao: "destinatarios", unidade_id: auth.unidadeId, codigo_empresa: codigoEmpresa }))
        }
        if (corpo.acao === "enviar") return await enviar(auth, codigoEmpresa, corpo)
        return recusar("Ação inválida.", 400)
    } catch (error) {
        console.error("Erro no e-mail de faltas:", error)
        return recusar("Erro interno no servidor", 500)
    }
}

async function enviar(auth: AuthContext, codigoEmpresa: string, corpo: Record<string, unknown>) {
    const inicio = texto(corpo.inicio)
    const fim = texto(corpo.fim)
    const ids = new Set(textos(corpo.agendamentos))
    const destinatarios = textos(corpo.destinatarios)
    const assuntoModelo = texto(corpo.assunto)
    const mensagemModelo = texto(corpo.mensagem)

    if (!DATA.test(inicio) || !DATA.test(fim) || inicio > fim) return recusar("Período inválido.", 400)
    if (!ids.size) return recusar("Nenhuma falta selecionada.", 400)
    if (!destinatarios.length || destinatarios.length > MAX_DESTINATARIOS || !destinatarios.every(emailValido)) {
        return recusar(`Informe de 1 a ${MAX_DESTINATARIOS} e-mails válidos.`, 400)
    }
    if (!assuntoModelo || assuntoModelo.length > MAX_ASSUNTO) return recusar("Assunto vazio ou muito longo.", 400)
    if (!mensagemModelo || mensagemModelo.length > MAX_MENSAGEM) return recusar("Mensagem vazia ou muito longa.", 400)

    // As faltas são relidas no banco: a tela pode estar aberta há tempo.
    const supabase = await createClient()
    const doPeriodo = await paginar<FaltaBanco>((de, ate) => supabase
        .from("agendamentos")
        .select("id, data, horario, nome_empresa, codigo_funcionario, nome, tipo_compromisso")
        .eq("unidade_id", auth.unidadeId)
        .eq("codigo_empresa", codigoEmpresa)
        .gte("data", inicio)
        .lte("data", fim)
        .lt("data", hojeSaoPaulo())
        .is("atendimento_id", null)
        .is("removido_soc_em", null)
        .order("data")
        .order("horario")
        .order("id")
        .range(de, ate))
    const faltas = doPeriodo.filter((f) => ids.has(f.id))
    if (faltas.length !== ids.size) return recusar("As faltas desta empresa mudaram. Carregue os dados de novo.", 409)

    const empresa = faltas[0].nome_empresa || `Empresa ${codigoEmpresa}`
    const valores = valoresFaltas({ empresa, quantidade: faltas.length, inicio, fim })
    const assunto = trocarVariaveis(assuntoModelo, valores).replace(/\s+/g, " ")
    const mensagem = trocarVariaveis(mensagemModelo, valores)
    const html = emailEmHtml(mensagem, assinaturaDoModelo("faltas", await lerModelosEmail(supabase)))
    const anexo = excelFaltasBase64(faltas.map((f) => ({
        data: f.data,
        horario: f.horario,
        empresa,
        codigoEmpresa,
        nome: f.nome || "—",
        codigoFuncionario: f.codigo_funcionario,
        tipoRotulo: f.tipo_compromisso ? rotuloTipoCompromisso(f.tipo_compromisso) : "Sem tipo",
    })), inicio, fim)

    // Histórico antes do envio: sem registro, não envia.
    const { data: registro, error: erroRegistro } = await supabase
        .from("agendamentos_faltas_emails")
        .insert({
            unidade_id: auth.unidadeId,
            codigo_empresa: codigoEmpresa,
            nome_empresa: empresa,
            periodo_inicio: inicio,
            periodo_fim: fim,
            agendamento_ids: [...ids],
            destinatarios,
            assunto,
            mensagem,
            usuario_id: auth.user.id,
            usuario_email: auth.user.email ?? null,
        })
        .select("id")
        .single()
    if (erroRegistro) {
        console.error("Erro ao registrar o e-mail de faltas:", erroRegistro)
        return recusar("Não foi possível registrar o envio. Nada foi enviado.", 500)
    }

    const concluir = async (situacao: "enviado" | "erro" | "sem_confirmacao", erro: string | null = null) => {
        const { error } = await supabase.from("agendamentos_faltas_emails").update({ situacao, erro }).eq("id", registro.id)
        if (error) console.error("Erro ao atualizar o histórico do e-mail de faltas:", error)
    }

    // Só uma resposta do próprio fluxo diz se o e-mail saiu. Queda de conexão ou
    // erro do gateway fica "sem confirmação", para ninguém reenviar sem conferir.
    let resposta: { ok?: unknown; erro?: unknown } | null = null
    let status = 504
    try {
        const n8n = await chamarN8n(URL_FLUXO(), {
            acao: "enviar",
            unidade_id: auth.unidadeId,
            destinatarios,
            assunto,
            html,
            anexo: { nome: nomeArquivoFaltas(inicio, fim, codigoEmpresa), base64: anexo },
        })
        status = n8n.status
        resposta = await n8n.json()
    } catch (error) {
        console.error("Sem resposta do n8n no e-mail de faltas:", error)
    }

    if (resposta?.ok === true) {
        await concluir("enviado")
        return NextResponse.json({ situacao: "enviado" })
    }
    // 404: o webhook não existe ou não está publicado, então nada foi enviado.
    if (status === 404 || typeof resposta?.erro === "string") {
        const motivo = typeof resposta?.erro === "string" ? resposta.erro : "Fluxo de envio não publicado no n8n."
        await concluir("erro", motivo)
        return recusar(motivo, status === 422 ? 422 : 502)
    }
    await concluir("sem_confirmacao", `Resposta ${status} do n8n`)
    return NextResponse.json({ situacao: "sem_confirmacao" }, { status: 202 })
}
