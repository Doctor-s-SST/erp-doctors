-- E-mail de faltas às empresas (Relatórios > Agendamentos) e parâmetros das integrações.
--
-- 1. integracao_soc.parametros: tipos de documento do SOCGED, perfis de contato do
--    SOC e e-mails corporativos, por chave (Configurações > Integrações).
-- 2. agendamentos_faltas_emails: histórico dos envios.
--
-- Rodar no SQL Editor do Supabase antes de publicar o sistema. Não altera dados existentes.

BEGIN;

-- 1. Parâmetros das integrações -------------------------------------------------
ALTER TABLE public.integracao_soc
    ADD COLUMN IF NOT EXISTS parametros jsonb DEFAULT '{}'::jsonb NOT NULL;

COMMENT ON COLUMN public.integracao_soc.parametros IS 'Parâmetros das integrações por chave (configuracoes/integracoes/catalogo.ts): tipos de documento do SOCGED, perfis de contato e e-mails corporativos. Lidos pelo n8n; sem segredos.';

CREATE OR REPLACE FUNCTION public.get_integracao_soc() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_unidade uuid := public.get_my_unit();
    v_config jsonb;
    v_eds jsonb;
BEGIN
    IF v_unidade IS NULL OR NOT COALESCE(public.check_is_admin(), false) THEN
        RAISE EXCEPTION 'Acesso permitido apenas ao administrador da unidade';
    END IF;

    SELECT jsonb_build_object(
        'empresa_principal', c.empresa_principal,
        'codigo_responsavel', c.codigo_responsavel,
        'codigo_usuario', c.codigo_usuario,
        'ws_username', c.ws_username,
        'ws_url', c.ws_url,
        'ws_urls', c.ws_urls,
        'ws_senha_definida', COALESCE(c.ws_senha, '') <> '',
        'ws_senha_final', CASE WHEN COALESCE(c.ws_senha, '') <> '' THEN right(c.ws_senha, 4) END,
        'codigo_usuario_agenda', c.codigo_usuario_agenda,
        'codigo_medico_ficha', c.codigo_medico_ficha,
        'parametros', c.parametros,
        'updated_at', c.updated_at
    )
    INTO v_config
    FROM public.integracao_soc c
    WHERE c.unidade_id = v_unidade;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', e.id,
        'identificador', e.identificador,
        'nome', e.nome,
        'codigo', e.codigo,
        'chave_definida', COALESCE(e.chave, '') <> '',
        'chave_final', CASE WHEN COALESCE(e.chave, '') <> '' THEN right(trim(e.chave), 4) END,
        'ativo', e.ativo,
        'observacao', e.observacao,
        'updated_at', e.updated_at
    ) ORDER BY e.nome), '[]'::jsonb)
    INTO v_eds
    FROM public.integracao_soc_exporta_dados e
    WHERE e.unidade_id = v_unidade;

    RETURN jsonb_build_object('config', v_config, 'exporta_dados', v_eds);
END;
$$;

COMMENT ON FUNCTION public.get_integracao_soc() IS 'Configuração do SOC da unidade do admin, sem segredos (só se estão definidos e os 4 últimos caracteres).';

-- p_config ganha parametros.
CREATE OR REPLACE FUNCTION public.salvar_integracao_soc(
    p_config jsonb,
    p_exporta_dados jsonb DEFAULT '[]'::jsonb,
    p_remover text[] DEFAULT '{}'::text[]
) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_unidade uuid := public.get_my_unit();
    v_item jsonb;
BEGIN
    IF v_unidade IS NULL OR NOT COALESCE(public.check_is_admin(), false) THEN
        RAISE EXCEPTION 'Acesso permitido apenas ao administrador da unidade';
    END IF;

    IF p_config IS NOT NULL THEN
        INSERT INTO public.integracao_soc AS c (
            unidade_id, empresa_principal, codigo_responsavel, codigo_usuario, ws_username, ws_url, ws_urls, ws_senha,
            codigo_usuario_agenda, codigo_medico_ficha, parametros, updated_at, updated_by
        )
        VALUES (
            v_unidade,
            NULLIF(trim(p_config->>'empresa_principal'), ''),
            NULLIF(trim(p_config->>'codigo_responsavel'), ''),
            NULLIF(trim(p_config->>'codigo_usuario'), ''),
            NULLIF(trim(p_config->>'ws_username'), ''),
            NULLIF(trim(p_config->>'ws_url'), ''),
            -- Só textos não vazios; vazio remove a URL.
            COALESCE((
                SELECT jsonb_object_agg(k, trim(v))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_config->'ws_urls') = 'object' THEN p_config->'ws_urls' ELSE '{}'::jsonb END) AS u(k, v)
                WHERE k ~ '^[a-z0-9_]{2,60}$' AND NULLIF(trim(v), '') IS NOT NULL
            ), '{}'::jsonb),
            NULLIF(trim(p_config->>'ws_senha'), ''),
            NULLIF(trim(p_config->>'codigo_usuario_agenda'), ''),
            NULLIF(trim(p_config->>'codigo_medico_ficha'), ''),
            COALESCE((
                SELECT jsonb_object_agg(k, trim(v))
                FROM jsonb_each_text(CASE WHEN jsonb_typeof(p_config->'parametros') = 'object' THEN p_config->'parametros' ELSE '{}'::jsonb END) AS p(k, v)
                WHERE k ~ '^[a-z0-9_]{2,60}$' AND NULLIF(trim(v), '') IS NOT NULL
            ), '{}'::jsonb),
            now(),
            auth.uid()
        )
        ON CONFLICT (unidade_id) DO UPDATE SET
            empresa_principal = EXCLUDED.empresa_principal,
            codigo_responsavel = EXCLUDED.codigo_responsavel,
            codigo_usuario = EXCLUDED.codigo_usuario,
            ws_username = EXCLUDED.ws_username,
            ws_url = EXCLUDED.ws_url,
            ws_urls = EXCLUDED.ws_urls,
            ws_senha = CASE
                WHEN COALESCE((p_config->>'limpar_ws_senha')::boolean, false) THEN NULL
                ELSE COALESCE(EXCLUDED.ws_senha, c.ws_senha)
            END,
            codigo_usuario_agenda = EXCLUDED.codigo_usuario_agenda,
            codigo_medico_ficha = EXCLUDED.codigo_medico_ficha,
            -- Chamada sem "parametros" (tela antiga aberta) mantém os atuais.
            parametros = CASE WHEN p_config ? 'parametros' THEN EXCLUDED.parametros ELSE c.parametros END,
            updated_at = now(),
            updated_by = auth.uid();
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_exporta_dados, '[]'::jsonb))
    LOOP
        IF NULLIF(trim(v_item->>'identificador'), '') IS NULL OR NULLIF(trim(v_item->>'nome'), '') IS NULL THEN
            RAISE EXCEPTION 'Exporta Dados sem identificador ou nome';
        END IF;

        INSERT INTO public.integracao_soc_exporta_dados AS e (unidade_id, identificador, nome, codigo, chave, ativo, observacao, updated_at, updated_by)
        VALUES (
            v_unidade,
            lower(trim(v_item->>'identificador')),
            trim(v_item->>'nome'),
            NULLIF(trim(v_item->>'codigo'), ''),
            NULLIF(trim(v_item->>'chave'), ''),
            COALESCE((v_item->>'ativo')::boolean, true),
            NULLIF(trim(v_item->>'observacao'), ''),
            now(),
            auth.uid()
        )
        ON CONFLICT (unidade_id, identificador) DO UPDATE SET
            nome = EXCLUDED.nome,
            codigo = EXCLUDED.codigo,
            chave = CASE
                WHEN COALESCE((v_item->>'limpar_chave')::boolean, false) THEN NULL
                ELSE COALESCE(EXCLUDED.chave, e.chave)
            END,
            ativo = EXCLUDED.ativo,
            observacao = EXCLUDED.observacao,
            updated_at = now(),
            updated_by = auth.uid();
    END LOOP;

    IF array_length(p_remover, 1) > 0 THEN
        DELETE FROM public.integracao_soc_exporta_dados
        WHERE unidade_id = v_unidade
          AND identificador = ANY (p_remover);
    END IF;
END;
$$;

-- 2. Histórico dos envios --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agendamentos_faltas_emails (
    id uuid DEFAULT gen_random_uuid() NOT NULL PRIMARY KEY,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unidade_id uuid NOT NULL REFERENCES public.unidades(id) ON DELETE CASCADE,
    codigo_empresa text NOT NULL,
    nome_empresa text,
    periodo_inicio date NOT NULL,
    periodo_fim date NOT NULL,
    agendamento_ids uuid[] NOT NULL,
    destinatarios text[] NOT NULL,
    assunto text NOT NULL,
    mensagem text NOT NULL,
    situacao text DEFAULT 'enviando' NOT NULL,
    erro text,
    usuario_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    usuario_email text,
    CONSTRAINT agendamentos_faltas_emails_situacao_check CHECK (situacao IN ('enviando', 'enviado', 'erro', 'sem_confirmacao'))
);

COMMENT ON TABLE public.agendamentos_faltas_emails IS 'Histórico dos e-mails de faltas enviados às empresas (Relatórios > Agendamentos). Uma linha por envio.';
COMMENT ON COLUMN public.agendamentos_faltas_emails.situacao IS 'enviando (gravado antes do envio), enviado, erro ou sem_confirmacao (o n8n não respondeu; o e-mail pode ter saído).';

CREATE INDEX IF NOT EXISTS agendamentos_faltas_emails_unidade_periodo_idx
    ON public.agendamentos_faltas_emails (unidade_id, periodo_fim, periodo_inicio);

ALTER TABLE public.agendamentos_faltas_emails ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agendamentos_faltas_emails FROM anon, authenticated;
GRANT SELECT, INSERT ON public.agendamentos_faltas_emails TO authenticated;
GRANT UPDATE (situacao, erro) ON public.agendamentos_faltas_emails TO authenticated;
GRANT ALL ON public.agendamentos_faltas_emails TO service_role;

DROP POLICY IF EXISTS faltas_emails_select ON public.agendamentos_faltas_emails;
CREATE POLICY faltas_emails_select ON public.agendamentos_faltas_emails FOR SELECT TO authenticated
    USING (EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.unidade_id = agendamentos_faltas_emails.unidade_id AND p.role::text IN ('admin', 'operador')
    ));

DROP POLICY IF EXISTS faltas_emails_insert ON public.agendamentos_faltas_emails;
CREATE POLICY faltas_emails_insert ON public.agendamentos_faltas_emails FOR INSERT TO authenticated
    WITH CHECK (usuario_id = auth.uid() AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.unidade_id = agendamentos_faltas_emails.unidade_id AND p.role::text IN ('admin', 'operador')
    ));

-- Só quem enviou, e só enquanto não houver resultado: depois a linha não muda.
DROP POLICY IF EXISTS faltas_emails_update ON public.agendamentos_faltas_emails;
CREATE POLICY faltas_emails_update ON public.agendamentos_faltas_emails FOR UPDATE TO authenticated
    USING (usuario_id = auth.uid() AND situacao = 'enviando')
    WITH CHECK (usuario_id = auth.uid());

COMMIT;

NOTIFY pgrst, 'reload schema';
