-- Modelos de e-mail, assinatura corporativa e servidor SMTP por unidade
-- (Configurações > E-mails).
--
-- Rodar no SQL Editor do Supabase depois de 2026-12-17_email_faltas.sql e antes de
-- publicar o sistema. Não altera dados existentes.

BEGIN;

CREATE TABLE IF NOT EXISTS public.email_configuracao (
    unidade_id uuid NOT NULL PRIMARY KEY REFERENCES public.unidades(id) ON DELETE CASCADE,
    modelos jsonb DEFAULT '{}'::jsonb NOT NULL,
    assinatura_texto text,
    assinatura_imagem_url text,
    smtp_host text,
    smtp_porta integer,
    smtp_seguranca text DEFAULT 'ssl' NOT NULL,
    smtp_usuario text,
    smtp_senha text,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    CONSTRAINT email_configuracao_smtp_porta_check CHECK (smtp_porta BETWEEN 1 AND 65535),
    CONSTRAINT email_configuracao_smtp_seguranca_check CHECK (smtp_seguranca IN ('ssl', 'starttls'))
);

COMMENT ON TABLE public.email_configuracao IS 'Modelos de e-mail, assinatura e SMTP da unidade (Configurações > E-mails). Pelo sistema, só pelas funções; serviço de back-end, com service_role.';
COMMENT ON COLUMN public.email_configuracao.modelos IS 'Só os modelos personalizados: { id: { assunto, mensagem } }. Os ids e os textos padrão estão em src/lib/modelos-email.ts.';
COMMENT ON COLUMN public.email_configuracao.smtp_host IS 'Servidor de envio, só cadastrado: os fluxos do n8n usam a credencial SMTP deles.';
COMMENT ON COLUMN public.email_configuracao.smtp_senha IS 'Segredo: não é devolvida ao navegador.';

ALTER TABLE public.email_configuracao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.email_configuracao FROM anon, authenticated;
GRANT ALL ON public.email_configuracao TO service_role;

-- Tela de configuração: só admin, sem a senha.
CREATE OR REPLACE FUNCTION public.get_email_configuracao() RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_unidade uuid := public.get_my_unit();
    v_config jsonb;
BEGIN
    IF v_unidade IS NULL OR NOT COALESCE(public.check_is_admin(), false) THEN
        RAISE EXCEPTION 'Acesso permitido apenas ao administrador da unidade';
    END IF;

    SELECT jsonb_build_object(
        'modelos', c.modelos,
        'assinatura_texto', c.assinatura_texto,
        'assinatura_imagem_url', c.assinatura_imagem_url,
        'smtp_host', c.smtp_host,
        'smtp_porta', c.smtp_porta,
        'smtp_seguranca', c.smtp_seguranca,
        'smtp_usuario', c.smtp_usuario,
        'smtp_senha_definida', COALESCE(c.smtp_senha, '') <> '',
        'updated_at', c.updated_at
    )
    INTO v_config
    FROM public.email_configuracao c
    WHERE c.unidade_id = v_unidade;

    RETURN COALESCE(v_config, '{}'::jsonb) || jsonb_build_object(
        'unidade_id', v_unidade,
        'contato_aso', (SELECT NULLIF(trim(i.parametros->>'aso_email_contato'), '') FROM public.integracao_soc i WHERE i.unidade_id = v_unidade)
    );
END;
$$;

COMMENT ON FUNCTION public.get_email_configuracao() IS 'Modelos, assinatura e SMTP da unidade do admin, sem a senha (só se está definida).';

CREATE OR REPLACE FUNCTION public.salvar_email_configuracao(p_config jsonb) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_unidade uuid := public.get_my_unit();
    v_atual public.email_configuracao;
    v_host text := NULLIF(trim(p_config->>'smtp_host'), '');
    v_usuario text := NULLIF(trim(p_config->>'smtp_usuario'), '');
    v_senha text := NULLIF(p_config->>'smtp_senha', '');
    v_porta integer := NULLIF(trim(p_config->>'smtp_porta'), '')::integer;
    v_imagem text := NULLIF(trim(p_config->>'assinatura_imagem_url'), '');
BEGIN
    IF v_unidade IS NULL OR NOT COALESCE(public.check_is_admin(), false) THEN
        RAISE EXCEPTION 'Acesso permitido apenas ao administrador da unidade';
    END IF;

    SELECT * INTO v_atual FROM public.email_configuracao WHERE unidade_id = v_unidade FOR UPDATE;

    IF v_host IS NULL THEN
        -- Sem servidor, não guarda a senha.
        v_usuario := NULL; v_senha := NULL; v_porta := NULL;
    ELSE
        IF v_senha IS NULL THEN
            -- A senha salva só vale para o mesmo servidor e a mesma conta.
            IF v_atual.smtp_host IS DISTINCT FROM v_host OR v_atual.smtp_usuario IS DISTINCT FROM v_usuario THEN
                RAISE EXCEPTION 'Informe a senha do SMTP: o servidor ou o usuário mudou';
            END IF;
            v_senha := v_atual.smtp_senha;
        END IF;
        IF v_porta IS NULL OR v_usuario IS NULL OR v_senha IS NULL THEN
            RAISE EXCEPTION 'Informe servidor, porta, usuário e senha do SMTP';
        END IF;
    END IF;

    IF v_imagem IS NOT NULL AND v_imagem !~* '^https?://[^\s"''<>]+$' THEN
        RAISE EXCEPTION 'Endereço da imagem da assinatura inválido';
    END IF;

    INSERT INTO public.email_configuracao AS c (
        unidade_id, modelos, assinatura_texto, assinatura_imagem_url,
        smtp_host, smtp_porta, smtp_seguranca, smtp_usuario, smtp_senha, updated_at, updated_by
    )
    VALUES (
        v_unidade,
        COALESCE((
            SELECT jsonb_object_agg(k, jsonb_build_object('assunto', left(trim(v->>'assunto'), 200), 'mensagem', left(trim(v->>'mensagem'), 5000)))
            FROM jsonb_each(CASE WHEN jsonb_typeof(p_config->'modelos') = 'object' THEN p_config->'modelos' ELSE '{}'::jsonb END) AS m(k, v)
            WHERE k ~ '^[a-z0-9_]{2,60}$' AND NULLIF(trim(v->>'assunto'), '') IS NOT NULL AND NULLIF(trim(v->>'mensagem'), '') IS NOT NULL
        ), '{}'::jsonb),
        left(NULLIF(trim(p_config->>'assinatura_texto'), ''), 2000),
        v_imagem,
        v_host, v_porta, COALESCE(NULLIF(p_config->>'smtp_seguranca', ''), 'ssl'), v_usuario, v_senha,
        now(), auth.uid()
    )
    ON CONFLICT (unidade_id) DO UPDATE SET
        modelos = EXCLUDED.modelos,
        assinatura_texto = EXCLUDED.assinatura_texto,
        assinatura_imagem_url = EXCLUDED.assinatura_imagem_url,
        smtp_host = EXCLUDED.smtp_host,
        smtp_porta = EXCLUDED.smtp_porta,
        smtp_seguranca = EXCLUDED.smtp_seguranca,
        smtp_usuario = EXCLUDED.smtp_usuario,
        smtp_senha = EXCLUDED.smtp_senha,
        updated_at = now(),
        updated_by = auth.uid();
END;
$$;

COMMENT ON FUNCTION public.salvar_email_configuracao(jsonb) IS 'Grava modelos, assinatura e SMTP da unidade do admin. Senha vazia mantém a atual, se servidor e usuário forem os mesmos; servidor vazio apaga o SMTP.';

-- Quem envia e-mail (faltas e ASO) lê os textos, sem dados do SMTP.
CREATE OR REPLACE FUNCTION public.get_modelos_email() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path = public
    AS $$
DECLARE
    v_unidade uuid := public.get_my_unit();
BEGIN
    IF v_unidade IS NULL THEN
        RAISE EXCEPTION 'Usuário sem unidade';
    END IF;

    RETURN (
        SELECT jsonb_build_object(
            'modelos', COALESCE(c.modelos, '{}'::jsonb),
            'assinatura_texto', c.assinatura_texto,
            'assinatura_imagem_url', c.assinatura_imagem_url,
            'contato_aso', NULLIF(trim(i.parametros->>'aso_email_contato'), '')
        )
        FROM (SELECT v_unidade AS id) u
        LEFT JOIN public.email_configuracao c ON c.unidade_id = u.id
        LEFT JOIN public.integracao_soc i ON i.unidade_id = u.id
    );
END;
$$;

COMMENT ON FUNCTION public.get_modelos_email() IS 'Modelos personalizados e assinatura da unidade do usuário, para montar os e-mails de faltas e de ASO.';

REVOKE ALL ON FUNCTION public.get_email_configuracao() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.salvar_email_configuracao(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_modelos_email() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_email_configuracao() TO authenticated;
GRANT EXECUTE ON FUNCTION public.salvar_email_configuracao(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_modelos_email() TO authenticated;

COMMIT;

NOTIFY pgrst, 'reload schema';
