-- Capacidade da agenda do SOC (horários livres por dia).
-- Depende de 2026-11-27_agendamentos_soc.sql e 2026-11-27_agendamentos_vinculo.sql.
--
-- O Exporta Dados "horários livres da agenda" (identificador horarios_livres) traz
-- uma linha por vaga livre, com data e horário. A capacidade do dia é calculada na
-- tela: vagas livres + agendados que continuam na agenda.
--
-- 1. agenda_vagas: uma linha por unidade e dia consultado. Dia com a agenda cheia
--    fica gravado com zero vagas livres; dia sem linha = nunca consultado.
-- 2. sincronizar_vagas_agenda(...): grava as vagas de um período.
-- 3. agendamentos_sincronizacoes.vagas: entrada do n8n, processada pelo trigger e
--    descartada, como já acontece com itens.
--
-- Rodar no SQL Editor do Supabase ANTES de importar o novo fluxo
-- sincronizar_agendamentos_soc. Compatível com o fluxo antigo. Não altera dados.

BEGIN;

-- 1. Vagas livres por dia ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agenda_vagas (
    unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
    data date NOT NULL,
    vagas_livres integer DEFAULT 0 NOT NULL,
    por_horario jsonb DEFAULT '{}'::jsonb NOT NULL,
    sincronizado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT agenda_vagas_pkey PRIMARY KEY (unidade_id, data)
);

COMMENT ON TABLE public.agenda_vagas IS 'Horários livres da agenda do SOC por dia (sincronizados pelo n8n). Capacidade do dia = vagas livres + agendados que continuam na agenda.';
COMMENT ON COLUMN public.agenda_vagas.vagas_livres IS 'Total de vagas livres na última sincronização do dia. Zero = agenda cheia ou sem grade.';
COMMENT ON COLUMN public.agenda_vagas.por_horario IS 'Vagas livres por horário, ex.: {"13:40": 1, "15:10": 3}.';

ALTER TABLE public.agenda_vagas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS agenda_vagas_leitura_unidade ON public.agenda_vagas;
CREATE POLICY agenda_vagas_leitura_unidade ON public.agenda_vagas
    FOR SELECT TO authenticated
    USING (unidade_id = public.get_my_unit());

REVOKE ALL ON public.agenda_vagas FROM anon, authenticated;
GRANT SELECT ON public.agenda_vagas TO authenticated;
GRANT ALL ON public.agenda_vagas TO service_role;

-- 2. Gravação ---------------------------------------------------------------------
-- p_vagas: [{ data, horario, quantidade }]
-- De hoje em diante: grava todos os dias do período (sem vaga = zero).
-- Dias passados: só completa os que faltam (histórico) e que têm agendados
-- sincronizados, a partir do primeiro dia devolvido pelo SOC. Dia sem vaga livre
-- fica com zero (agenda cheia). O que já foi gravado no próprio dia não muda.
CREATE OR REPLACE FUNCTION public.sincronizar_vagas_agenda(
    p_unidade_id uuid,
    p_data_inicio date,
    p_data_fim date,
    p_vagas jsonb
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
    gravados AS (
        INSERT INTO public.agenda_vagas AS v (unidade_id, data, vagas_livres, por_horario)
        SELECT p_unidade_id, d.dia, COALESCE(p.total, 0), COALESCE(p.por_horario, '{}'::jsonb)
        FROM (
            SELECT g::date AS dia
            FROM generate_series(p_data_inicio::timestamp, p_data_fim::timestamp, interval '1 day') AS g
        ) d
        LEFT JOIN por_dia p ON p.data = d.dia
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
            sincronizado_em = now()
        WHERE v.data >= v_hoje
        RETURNING 1
    )
    SELECT count(*) INTO v_dias FROM gravados;

    RETURN v_dias;
END;
$$;

COMMENT ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb) IS 'Grava as vagas livres da agenda do SOC por dia (chamada pelo trigger de agendamentos_sincronizacoes); devolve os dias gravados.';

REVOKE ALL ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_vagas_agenda(uuid, date, date, jsonb) TO service_role;

-- 3. Entrada do n8n ---------------------------------------------------------------
ALTER TABLE public.agendamentos_sincronizacoes ADD COLUMN IF NOT EXISTS vagas jsonb;

COMMENT ON COLUMN public.agendamentos_sincronizacoes.vagas IS 'Vagas livres recebidas do n8n: { inicio, fim, itens: [{ data, horario, quantidade }] }. Processado pelo trigger e descartado.';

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

        -- Vagas livres: uma falha aqui não desfaz os agendamentos já gravados.
        IF NEW.situacao = 'ok' AND v_vagas IS NOT NULL AND jsonb_typeof(v_vagas) <> 'null' THEN
            BEGIN
                IF jsonb_typeof(v_vagas) = 'string' THEN
                    v_vagas := (v_vagas #>> '{}')::jsonb;
                END IF;
                v_dias_vagas := public.sincronizar_vagas_agenda(
                    NEW.unidade_id,
                    (v_vagas->>'inicio')::date,
                    (v_vagas->>'fim')::date,
                    v_vagas->'itens'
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

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão (voltar antes o fluxo antigo no n8n):
-- rodar de novo a fn_processar_sincronizacao_agendamentos de 2026-11-27_agendamentos_vinculo.sql
-- ALTER TABLE public.agendamentos_sincronizacoes DROP COLUMN IF EXISTS vagas;
-- DROP FUNCTION IF EXISTS public.sincronizar_vagas_agenda(uuid, date, date, jsonb);
-- DROP TABLE IF EXISTS public.agenda_vagas;
