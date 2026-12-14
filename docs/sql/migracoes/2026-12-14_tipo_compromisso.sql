-- Tipo de compromisso da agenda do SOC: a documentação do Exporta Dados traz 1 e 2
-- trocados. Na prática 1 é Admissional e 2 é Periódico (iguais ao tipo de exame do
-- pedido). Só o comentário da coluna muda; os valores gravados já estão certos.

COMMENT ON COLUMN public.agendamentos.tipo_compromisso IS 'TIPOCOMPROMISSO do SOC: 1 Admissional, 2 Periódico, 3 Retorno ao Trabalho, 4 Mudança de Função, 5 Demissional, 6 Monitoramento Pontual, 10 Consulta, 12 Acidente, 13 Licença Médica, 14 Enfermagem, 20 Terceiros, 30 Consulta Assistencial, 50 Odontológica, >900 Ficha Personalizada. A documentação do Exporta Dados traz 1 e 2 trocados.';

-- Reversão:
-- COMMENT ON COLUMN public.agendamentos.tipo_compromisso IS 'TIPOCOMPROMISSO do SOC: 1 Periódico, 2 Admissional, 3 Retorno ao Trabalho, 4 Mudança de Função, 5 Demissional, 6 Monitoramento Pontual, 10 Consulta, 12 Acidente, 13 Licença Médica, 14 Enfermagem, 20 Terceiros, 30 Consulta Assistencial, 50 Odontológica, >900 Ficha Personalizada.';
