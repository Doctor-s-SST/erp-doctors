import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/api-auth";
import { chamarN8n, repassarN8n } from "@/lib/n8n";

export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthSession();
        if (!auth.authorized) return auth.response;

        const file = (await req.formData()).get("file") as File;
        if (!file) return NextResponse.json({ error: "Arquivo não enviado" }, { status: 400 });

        const corpo = new FormData();
        corpo.append("file", file, file.name);
        return await repassarN8n(await chamarN8n(process.env.N8N_WEBHOOK_URL, corpo));
    } catch (error) {
        console.error("Erro na API Route:", error);
        return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 });
    }
}
