-- Totem: data de resultado configurável e alertas para a recepção.
--
-- unidades (Configurações > Unidade > Totem), lidas pelo fluxo totem_soc do n8n:
--   totem_gravar_data_resultado: grava no SOC a data de resultado (hoje) nos
--     exames da ficha criada pelo totem.
--   totem_exames_sem_data_resultado: exames que ficam sem data mesmo com a opção
--     ligada (código SOC ou parte do nome, sem acento/maiúscula). Ex.: clínico.
--
-- atendimentos.alertas_totem: avisos do atendimento criado pelo totem, mostrados
--   na Chamada de Senhas (recepção) com um ícone. Lista de { tipo, texto }:
--   demissional, sem_medico, exames_fora_kanban, data_resultado, aso.
--   Gravado pelo próprio usuário do totem (política atendimentos_unit_isolation).
--
-- Rodar no SQL Editor do Supabase. Não altera dados existentes.

BEGIN;

ALTER TABLE public.unidades
    ADD COLUMN IF NOT EXISTS totem_gravar_data_resultado boolean DEFAULT true NOT NULL,
    ADD COLUMN IF NOT EXISTS totem_exames_sem_data_resultado text[] DEFAULT '{}'::text[] NOT NULL;

COMMENT ON COLUMN public.unidades.totem_gravar_data_resultado IS 'Totem: grava no SOC a data de resultado (hoje) nos exames da ficha criada pelo totem.';
COMMENT ON COLUMN public.unidades.totem_exames_sem_data_resultado IS 'Totem: exames sem data de resultado mesmo com a gravação ligada (código SOC ou parte do nome, sem acento/maiúscula).';

ALTER TABLE public.atendimentos
    ADD COLUMN IF NOT EXISTS alertas_totem jsonb;

COMMENT ON COLUMN public.atendimentos.alertas_totem IS 'Avisos do atendimento criado pelo totem para a recepção: [{ tipo, texto }] (demissional, sem_medico, exames_fora_kanban, data_resultado, aso). Nulo = sem aviso.';

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão:
-- ALTER TABLE public.atendimentos DROP COLUMN IF EXISTS alertas_totem;
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS totem_exames_sem_data_resultado;
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS totem_gravar_data_resultado;
