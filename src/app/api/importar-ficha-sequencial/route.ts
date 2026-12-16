import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/api-auth";
import { chamarN8n, repassarN8n } from "@/lib/n8n";

export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthSession();
        if (!auth.authorized) return auth.response;

        const { sequencial } = await req.json();
        if (!sequencial) {
            return NextResponse.json({ error: "Sequencial não informado" }, { status: 400 });
        }

        // A unidade diz ao fluxo qual configuração do SOC usar (Configurações > Integrações).
        return await repassarN8n(await chamarN8n(process.env.N8N_WEBHOOK_SEQUENCIAL_URL, { sequencial, unidade_id: auth.unidadeId }));
    } catch (error) {
        console.error("Erro na rota sequencial:", error);
        return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 });
    }
}
