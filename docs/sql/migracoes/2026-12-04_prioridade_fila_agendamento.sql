-- Prioridade nas filas: por tempo de espera (ordem de chegada) ou agendados no SOC
-- primeiro (fase 3 dos agendamentos). Configuração em Configurações > Unidade >
-- Atendimento.
--
-- A ordem das filas é calculada nas telas (Chamada de Senhas e fila da
-- especialidade); as funções get_fila_especialidade_novo e
-- get_painel_recepcao_novo não mudam. Com 'chegada' (padrão), nada muda.
--
-- Rodar no SQL Editor do Supabase. Não altera dados existentes.

BEGIN;

ALTER TABLE public.unidades
    ADD COLUMN IF NOT EXISTS prioridade_fila text DEFAULT 'chegada' NOT NULL;

ALTER TABLE public.unidades DROP CONSTRAINT IF EXISTS unidades_prioridade_fila_check;
ALTER TABLE public.unidades
    ADD CONSTRAINT unidades_prioridade_fila_check CHECK (prioridade_fila IN ('chegada', 'agendamento'));

COMMENT ON COLUMN public.unidades.prioridade_fila IS 'Ordem padrão das filas: chegada (tempo de espera) ou agendamento (agendados no SOC cujo horário já chegou vêm primeiro, pela hora agendada; os demais seguem por tempo de espera).';

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão:
-- ALTER TABLE public.unidades DROP CONSTRAINT IF EXISTS unidades_prioridade_fila_check;
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS prioridade_fila;
