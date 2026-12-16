/**
 * Chamadas aos webhooks do n8n. Só no servidor (rotas /api): usa N8N_API_KEY.
 */

import { NextRequest, NextResponse } from "next/server"
import { getAuthSession } from "@/lib/api-auth"

/** POST com a chave do n8n: objeto vai como JSON; FormData, como formulário. */
export async function chamarN8n(url: string | undefined, corpo: FormData | Record<string, unknown>): Promise<Response> {
    if (!url) throw new Error("URL do webhook do n8n não configurada no ambiente")
    const formulario = corpo instanceof FormData
    return fetch(url, {
        method: "POST",
        headers: {
            "x-api-key": process.env.N8N_API_KEY!,
            ...(formulario ? {} : { "Content-Type": "application/json" }),
        },
        body: formulario ? corpo : JSON.stringify(corpo),
    })
}

/** Devolve à tela a resposta do n8n; recusa vira { error } com o mesmo status. */
export async function repassarN8n(resposta: Response): Promise<NextResponse> {
    if (resposta.ok) return NextResponse.json(await resposta.json())

    const texto = await resposta.text()
    console.error("Erro n8n:", texto)
    let motivo: unknown
    try {
        // Só os fluxos que leem Integrações devolvem { erro } com o motivo para o usuário.
        motivo = JSON.parse(texto)?.erro
    } catch {
        // resposta que não é JSON: mensagem padrão
    }
    return NextResponse.json(
        { error: typeof motivo === "string" && motivo ? motivo : "n8n recusou a requisição" },
        { status: resposta.status }
    )
}

/**
 * Handler das rotas de relatório e indicadores: form data com dataInicio e
 * dataFim (mais os campos extras), sempre com a unidade do perfil do usuário.
 */
export async function consultarPeriodoN8n(req: NextRequest, url: string | undefined, camposExtras: string[] = []): Promise<NextResponse> {
    try {
        const recebido = await req.formData()
        const auth = await getAuthSession()
        if (!auth.authorized) return auth.response

        const dataInicio = recebido.get("dataInicio")
        const dataFim = recebido.get("dataFim")
        if (!dataInicio || !dataFim) {
            return NextResponse.json({ error: "Datas não fornecidas" }, { status: 400 })
        }

        const corpo = new FormData()
        corpo.append("dataInicio", dataInicio)
        corpo.append("dataFim", dataFim)
        corpo.append("unidadeId", auth.unidadeId)
        for (const campo of camposExtras) corpo.append(campo, recebido.get(campo) || "")

        return await repassarN8n(await chamarN8n(url, corpo))
    } catch (error) {
        console.error("Erro na API Route:", error)
        return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 })
    }
}
