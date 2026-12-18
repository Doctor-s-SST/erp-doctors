-- Agenda do SOC por um único Exporta Dados (compromissos_agenda) e horários
-- reservados na capacidade.
-- Depende de 2026-12-16_agenda_vagas.sql.
--
-- O fluxo sincronizar_agendamentos_soc passa a ler a agenda do período num só
-- Exporta Dados, com horário, situação e sequencial da ficha (antes: ED1 sem horário
-- e ED2 por funcionário, só para datas futuras). Junto com as vagas livres, o fluxo
-- manda os horários reservados: ocupados na agenda sem um agendado próprio (reserva
-- sem funcionário e o segundo horário do mesmo funcionário no dia).
--
-- 1. agenda_vagas: colunas reservados e reservados_por_horario.
-- 2. sincronizar_vagas_agenda(...): recebe também os reservados (opcional).
-- 3. fn_processar_sincronizacao_agendamentos(): repassa vagas.reservados.
--
-- Rodar no SQL Editor do Supabase ANTES de importar o novo fluxo. Compatível com o
-- fluxo atual (sem reservados, as colunas ficam como estão). Não altera dados.
-- Os Exporta Dados agendados_agenda e agendamentos_funcionario deixam de ser usados;
-- os cadastros ficam no grupo "Outros" de Integrações até alguém excluir.

BEGIN;

-- 1. Horários reservados por dia ---------------------------------------------------
ALTER TABLE public.agenda_vagas
    ADD COLUMN IF NOT EXISTS reservados integer DEFAULT 0 NOT NULL,
    ADD COLUMN IF NOT EXISTS reservados_por_horario jsonb DEFAULT '{}'::jsonb NOT NULL;

COMMENT ON TABLE public.agenda_vagas IS 'Horários livres e reservados da agenda do SOC por dia (sincronizados pelo n8n). Capacidade do dia = vagas livres + reservados + agendados que continuam na agenda.';
COMMENT ON COLUMN public.agenda_vagas.reservados IS 'Horários ocupados sem agendado próprio (reserva sem funcionário ou segundo horário do mesmo funcionário), na última sincronização do dia.';
COMMENT ON COLUMN public.agenda_vagas.reservados_por_horario IS 'Reservados por horário, ex.: {"08:30": 1, "09:40": 2}.';

-- 2. Gravação ---------------------------------------------------------------------
-- p_reservados: [{ data, horario, quantidade }] ou nulo (fluxo antigo: não mexe nos
-- reservados). De hoje em diante, os dias do período ficam com o que veio (sem
-- reservado = zero); dias passados não mudam.
DROP FUNCTION IF EXISTS public.sincronizar_vagas_agenda(uuid, date, date, jsonb);

CREATE OR REPLACE FUNCTION public.sincronizar_vagas_agenda(
    p_unidade_id uuid,
    p_data_inicio date,
    p_data_fim date,
    p_vagas jsonb,
    p_reservados jsonb DEFAULT NULL
) RETURNS integer
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
    v_dias integer := 0;
BEGIN
    IF p_data_inicio IS NULL OR p_data_fim IS NULL OR p_data_fim < p_data_inicio OR p_data_fim - p_data_inicio > 60 THEN
        RAISE EXCEPTION 'Período das vagas inválido';
    END IF;
    IF p_vagas IS NULL OR jsonb_typeof(p_vagas) <> 'array' THEN
        RAISE EXCEPTION 'Lista de vagas inválida';
    END IF;
    IF p_reservados IS NOT NULL AND jsonb_typeof(p_reservados) NOT IN ('array', 'null') THEN
        RAISE EXCEPTION 'Lista de reservados inválida';
    END IF;

    WITH itens AS (
        SELECT x.data, to_char(x.horario, 'HH24:MI') AS horario, sum(x.quantidade)::integer AS quantidade
        FROM jsonb_to_recordset(p_vagas) AS x(data date, horario time, quantidade integer)
        WHERE x.data BETWEEN p_data_inicio AND p_data_fim
          AND x.horario IS NOT NULL
          AND x.quantidade > 0
        GROUP BY 1, 2
    ),
    por_dia AS (
        SELECT data, sum(quantidade)::integer AS total, jsonb_object_agg(horario, quantidade) AS por_horario
        FROM itens
        GROUP BY data
    ),
    reservas AS (
        SELECT x.data, to_char(x.horario, 'HH24:MI') AS horario, sum(x.quantidade)::integer AS quantidade
        FROM jsonb_to_recordset(CASE WHEN jsonb_typeof(p_reservados) = 'array' THEN p_reservados ELSE '[]'::jsonb END)
            AS x(data date, horario time, quantidade integer)
        WHERE x.data BETWEEN p_data_inicio AND p_data_fim
          AND x.horario IS NOT NULL
          AND x.quantidade > 0
        GROUP BY 1, 2
    ),
    reservas_por_dia AS (
        SELECT data, sum(quantidade)::integer AS total, jsonb_object_agg(horario, quantidade) AS por_horario
        FROM reservas
        GROUP BY data
    ),
    gravados AS (
        INSERT INTO public.agenda_vagas AS v (unidade_id, data, vagas_livres, por_horario, reservados, reservados_por_horario)
        SELECT p_unidade_id, d.dia, COALESCE(p.total, 0), COALESCE(p.por_horario, '{}'::jsonb),
               COALESCE(r.total, 0), COALESCE(r.por_horario, '{}'::jsonb)
        FROM (
            SELECT g::date AS dia
            FROM generate_series(p_data_inicio::timestamp, p_data_fim::timestamp, interval '1 day') AS g
        ) d
        LEFT JOIN por_dia p ON p.data = d.dia
        LEFT JOIN reservas_por_dia r ON r.data = d.dia
        WHERE d.dia >= v_hoje
           OR (
               d.dia >= (SELECT min(data) FROM por_dia)
               AND EXISTS (
                   SELECT 1 FROM public.agendamentos a
                   WHERE a.unidade_id = p_unidade_id AND a.data = d.dia
               )
           )
        ON CONFLICT (unidade_id, data) DO UPDATE SET
            vagas_livres = EXCLUDED.vagas_livres,
            por_horario = EXCLUDED.por_horario,
            reservados = CASE WHEN p_reservados IS NULL THEN v.reservados ELSE EXCLUDED.reservados END,
            reservados_por_horario = CASE WHEN p_reservados IS NULL THEN v.reservados_por_horario ELSE EXCLUDED.reservados_por_horario END,
            sincronizado_em = now()
        WHERE v.data >= v_hoje
        RETURNING 1
    )
    SELECT count(*) INTO v_dias FROM gravados;

    RETURN v_dias;
END;
$$;

COMMENT ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb, jsonb) IS 'Grava as vagas livres e os horários reservados da agenda do SOC por dia (chamada pelo trigger de agendamentos_sincronizacoes); devolve os dias gravados.';

REVOKE ALL ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb, jsonb) TO service_role;

-- 3. Trigger: repassa os reservados -------------------------------------------------
CREATE OR REPLACE FUNCTION public.fn_processar_sincronizacao_agendamentos() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_itens jsonb := NEW.itens;
    v_vagas jsonb := NEW.vagas;
    v_vinculados integer;
    v_dias_vagas integer;
BEGIN
    -- O node do Supabase pode mandar a lista como texto JSON.
    IF v_itens IS NOT NULL AND jsonb_typeof(v_itens) = 'string' THEN
        v_itens := (v_itens #>> '{}')::jsonb;
    END IF;

    IF v_itens IS NULL OR jsonb_typeof(v_itens) <> 'array' OR NEW.data_inicio IS NULL OR NEW.data_fim IS NULL THEN
        NEW.situacao := COALESCE(NEW.situacao, 'falha_consulta');
    ELSE
        BEGIN
            NEW.quantidade := jsonb_array_length(v_itens);
            NEW.resultado := public.sincronizar_agendamentos(NEW.unidade_id, NEW.data_inicio, NEW.data_fim, v_itens);
            -- Agendamento que chegou depois do paciente: liga agora.
            v_vinculados := public.vincular_agendamentos_pendentes(NEW.unidade_id, NEW.data_inicio, NEW.data_fim);
            NEW.resultado := NEW.resultado || jsonb_build_object('vinculados', v_vinculados);
            NEW.situacao := 'ok';
        EXCEPTION WHEN OTHERS THEN
            NEW.situacao := 'erro';
            NEW.erro := SQLERRM;
        END;

        -- Vagas livres e reservados: uma falha aqui não desfaz os agendamentos já gravados.
        IF NEW.situacao = 'ok' AND v_vagas IS NOT NULL AND jsonb_typeof(v_vagas) <> 'null' THEN
            BEGIN
                IF jsonb_typeof(v_vagas) = 'string' THEN
                    v_vagas := (v_vagas #>> '{}')::jsonb;
                END IF;
                v_dias_vagas := public.sincronizar_vagas_agenda(
                    NEW.unidade_id,
                    (v_vagas->>'inicio')::date,
                    (v_vagas->>'fim')::date,
                    v_vagas->'itens',
                    v_vagas->'reservados'
                );
                NEW.resultado := NEW.resultado || jsonb_build_object('dias_com_vagas', v_dias_vagas);
            EXCEPTION WHEN OTHERS THEN
                NEW.resultado := NEW.resultado || jsonb_build_object('erro_vagas', SQLERRM);
            END;
        END IF;
    END IF;

    NEW.itens := NULL;
    NEW.vagas := NULL;

    -- Guarda 90 dias de histórico.
    DELETE FROM public.agendamentos_sincronizacoes
    WHERE unidade_id = NEW.unidade_id
      AND created_at < now() - interval '90 days';

    RETURN NEW;
END;
$$;

COMMENT ON COLUMN public.integracao_soc_exporta_dados.identificador IS 'Nome técnico usado pelos fluxos (ex.: compromissos_agenda, horarios_livres, pedido_exame).';

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão (voltar antes o fluxo antigo no n8n e recadastrar agendados_agenda e
-- agendamentos_funcionario em Integrações, se tiverem sido excluídos):
-- rodar de novo as partes 2 e 3 (sincronizar_vagas_agenda e o trigger) de 2026-12-16_agenda_vagas.sql
-- DROP FUNCTION IF EXISTS public.sincronizar_vagas_agenda(uuid, date, date, jsonb, jsonb);
-- ALTER TABLE public.agenda_vagas DROP COLUMN IF EXISTS reservados, DROP COLUMN IF EXISTS reservados_por_horario;
