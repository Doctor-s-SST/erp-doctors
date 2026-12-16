import { NextRequest } from "next/server";
import { consultarPeriodoN8n } from "@/lib/n8n";

export async function POST(req: NextRequest) {
    return consultarPeriodoN8n(req, process.env.N8N_WEBHOOK_INDICADORES_ESPECIALIDADES_URL, ["especialidades"]);
}
