-- Totem: regra dos exames da ficha criada pelo totem (incluirPedidoExame).
-- Configuração em Configurações > Unidade > Totem.
--
-- O fluxo totem_soc do n8n lê estas colunas (Supabase, service_role):
--   totem_meses_antecedencia: exame que vence até o fim do mês atual + N meses
--     entra no pedido (igualar vencimentos). Também é o período da Convocação de Exames.
--   totem_exames_padrao: exames que entram sempre (código SOC ou parte do nome,
--     sem diferenciar acento e maiúscula). Padrão: o clínico.
--
-- Rodar no SQL Editor do Supabase. Não altera dados existentes.

BEGIN;

ALTER TABLE public.unidades
    ADD COLUMN IF NOT EXISTS totem_meses_antecedencia smallint DEFAULT 1 NOT NULL,
    ADD COLUMN IF NOT EXISTS totem_exames_padrao text[] DEFAULT ARRAY['clínico']::text[] NOT NULL;

ALTER TABLE public.unidades DROP CONSTRAINT IF EXISTS unidades_totem_meses_antecedencia_check;
ALTER TABLE public.unidades
    ADD CONSTRAINT unidades_totem_meses_antecedencia_check CHECK (totem_meses_antecedencia BETWEEN 0 AND 24);

COMMENT ON COLUMN public.unidades.totem_meses_antecedencia IS 'Totem: meses de antecedência para antecipar exames (vence até o fim do mês atual + N entra no pedido). 0 = só os do mês atual e vencidos.';
COMMENT ON COLUMN public.unidades.totem_exames_padrao IS 'Totem: exames que entram sempre no pedido (código SOC ou parte do nome, sem acento/maiúscula). Ex.: clínico.';

COMMIT;

NOTIFY pgrst, 'reload schema';

-- Reversão:
-- ALTER TABLE public.unidades DROP CONSTRAINT IF EXISTS unidades_totem_meses_antecedencia_check;
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS totem_meses_antecedencia;
-- ALTER TABLE public.unidades DROP COLUMN IF EXISTS totem_exames_padrao;
