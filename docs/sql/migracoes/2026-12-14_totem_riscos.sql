-- Totem: riscos que exigem o formulário psicossocial (fase 2).
-- Configuração em Configurações > Unidade > Totem.
--
-- unidades.totem_riscos_formulario: riscos do SOC (Exporta Dados Riscos do
--   Funcionário) que exigem o formulário: código do risco, código eSocial do
--   agente ou parte do nome, sem acento/maiúscula. Vazio = o totem não consulta
--   os riscos. Com risco encontrado, o atendimento ganha o alerta "formulario"
--   (atendimentos.alertas_totem) na Chamada de Senhas.
--
-- Rodar no SQL Editor do Supabase. Não altera dados existentes.

BEGIN;

ALTER TABLE public.unidades
    ADD COLUMN IF NOT EXISTS totem_riscos_formulario text[] DEFAULT '{}'::text[] NOT NULL;

COMMENT ON COLUMN public.unidades.totem_riscos_formulario IS 'Totem: riscos do SOC que exigem o formulário psicossocial (código do risco, código eSocial ou parte do nome, sem acento/maiúscula). Vazio = não consulta.';

COMMENT ON COLUMN public.atendimentos.alertas_totem IS 'Avisos do atendimento criado pelo totem para a recepção: [{ tipo, texto }] (demissional, sem_medico, exames_fora_kanban, data_resultado, aso, formulario). Nulo = sem aviso.';

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão:
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS totem_riscos_formulario;
