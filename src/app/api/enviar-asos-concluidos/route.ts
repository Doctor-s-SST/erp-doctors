import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/api-auth";
import { createClient } from "@/lib/server-supabase";
import { STATUS_QUE_PODEM_VOLTAR } from "@/lib/aso-assinatura";
import { lerModelosEmail } from "@/lib/ler-modelos-email";
import { emailsDeAso } from "@/lib/modelos-email";

const PERFIS_QUE_VOLTAM_STATUS = ["admin", "operador", "recepcao"];

/** `status: "error"` e `mensagem` fazem a tela mostrar o motivo da recusa. */
const recusar = (mensagem: string, status: number) =>
  NextResponse.json({ status: "error", mensagem, error: mensagem }, { status });

/** Textos de Configurações > E-mails. Sem eles, o fluxo usa o texto que já tem. */
async function lerEmails() {
  try {
    return emailsDeAso(await lerModelosEmail(await createClient()));
  } catch (error) {
    console.error("Erro ao ler os modelos de e-mail de ASO:", error);
    return {};
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthSession();
    if (!auth.authorized) {
      return auth.response;
    }

    const body = await req.json();
    const { selecionados } = body;
    const jobIdSolicitado = typeof body.jobId === "string" ? body.jobId.trim() : "";

    if (!selecionados || !Array.isArray(selecionados) || selecionados.length === 0) {
      return NextResponse.json(
        { error: "Nenhum funcionário selecionado enviado." },
        { status: 400 }
      );
    }

    const payloadValido = selecionados.every(
      (item) => item?.paciente && typeof item?.acao === "string"
    );

    if (!payloadValido) {
      return NextResponse.json(
        { error: "Formato inválido. Cada item deve conter paciente e ação." },
        { status: 400 }
      );
    }

    // Voltar status: o ASO marcado pelo especialista retorna para a fila Assinar.
    // Confere perfil e status atual no banco antes de alterar o SOC.
    const voltandoStatus = body.voltarStatus === true;
    const statusAnterior = new Map<string, string>();
    if (voltandoStatus) {
      if (!PERFIS_QUE_VOLTAM_STATUS.includes(auth.profile?.role || "")) {
        return recusar("Seu perfil não pode voltar o status do ASO.", 403);
      }

      const ids = selecionados.map((item) => String(item.paciente.id || ""));
      if (ids.some((id) => !id) || selecionados.some((item) => item.acao !== "LIBERAR")) {
        return recusar("Formato inválido para voltar o status do ASO.", 400);
      }

      const supabase = await createClient();
      const { data: atuais, error: erroConsulta } = await supabase
        .from("pacientes_assinatura")
        .select("id, acao")
        .eq("unidade_id", auth.unidadeId)
        .in("id", ids)
        .in("acao", STATUS_QUE_PODEM_VOLTAR);

      if (erroConsulta) {
        console.error("Erro ao conferir status para voltar ASO:", erroConsulta);
        return recusar("Não foi possível conferir o status atual do ASO. Tente novamente.", 500);
      }

      atuais?.forEach((atual) => statusAnterior.set(atual.id, atual.acao));
      if (ids.some((id) => !statusAnterior.has(id))) {
        return recusar("Há ASO que já foi enviado ou já voltou para Assinar. Atualize a lista e tente de novo.", 409);
      }
    }

    const n8nResponse = await fetch(process.env.N8N_WEBHOOK_ENVIAR_ASOS_CONCLUIDOS_URL!, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.N8N_API_KEY!,
      },
      body: JSON.stringify({ selecionados, jobId: jobIdSolicitado || undefined, emails: await lerEmails() }),
    });

    const respostaTexto = await n8nResponse.text();
    let data: unknown;
    try {
      data = JSON.parse(respostaTexto);
    } catch {
      console.error("Resposta não JSON do n8n ao iniciar ação de ASO:", respostaTexto);
      if (jobIdSolicitado && [408, 502, 503, 504].includes(n8nResponse.status)) {
        return NextResponse.json(
          { status: "processing", jobId: jobIdSolicitado },
          { status: 202 }
        );
      }
      return NextResponse.json(
        { error: "O n8n não retornou um JSON válido." },
        { status: 502 }
      );
    }

    // O client ainda poderá validar um processing/done completo neste body.
    // Para respostas HTTP não exitosas, não registre auditoria como se o início
    // tivesse sido confirmado apenas pelo código de transporte.
    if (!n8nResponse.ok) {
      return NextResponse.json(data, { status: n8nResponse.status });
    }

    try {
      const supabase = await createClient();
      const uuidValido = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const logs = selecionados.map((item) => {
        const pacienteId = String(item.paciente?.id || "");

        return {
          paciente_assinatura_id: uuidValido.test(pacienteId) ? pacienteId : null,
          unidade_id: auth.unidadeId,
          nome_paciente: item.paciente?.nome_paciente || null,
          sequencial_ficha: item.paciente?.sequencial_ficha || null,
          acao: voltandoStatus ? "VOLTAR-STATUS" : item.acao,
          observacao: voltandoStatus
            ? `Voltou de ${statusAnterior.get(pacienteId)} para aguardando assinatura`
            : item.observacao || null,
          usuario_id: auth.user.id,
          usuario_email: auth.user.email || null,
        };
      });

      const { error: logError } = await supabase
        .from("pacientes_assinatura_logs")
        .insert(logs);

      if (logError) {
        // O envio ao n8n já ocorreu; não devolva erro para evitar reenvio duplicado.
        console.error("Erro ao registrar auditoria de ASO:", logError);
      }
    } catch (logError) {
      // O n8n já respondeu. A auditoria é uma etapa secundária e não pode
      // transformar o resultado confirmado em erro, incentivando um reenvio.
      console.error("Erro ao registrar auditoria de ASO:", logError);
    }

    return NextResponse.json(data, { status: n8nResponse.status });

  } catch (error) {
    console.error("Erro interno no backend:", error);
    return NextResponse.json({ error: "Erro interno no servidor" }, { status: 500 });
  }
}
