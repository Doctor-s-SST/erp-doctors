# Consumo e financeiro do SIGA

Consumo da **unidade logada** contra os parâmetros do contrato, com o valor do mês. Tela em `/dashboards/consumo` (menu **Consumo e Financeiro**, só admin). A unidade vem do perfil do usuário (`profiles.unidade_id`); não há escolha de outra unidade.

## Modelo de cobrança

Tabela da proposta comercial de 26/11/2026, em `src/lib/contrato-siga.ts` (`PLANOS`, `IMPLANTACAO`). Mudou a tabela comercial, muda esse arquivo.

Modalidades: **Combo** (Gestão de Filas + Gestão de ASO) ou **Individual** (um dos módulos).

| Plano | Combo/mês | Individual/mês | Logins | Senhas/mês | Envios de ASO/mês | Painéis | Unidades |
|---|---|---|---|---|---|---|---|
| Essencial | R$ 1.500 | R$ 1.000 | 15 | 1.000 | 1.000 | 1 | 1 |
| Plus | R$ 2.500 | R$ 1.800 | 40 | 3.000 | 3.000 | 3 | 1 |
| UP | R$ 4.000 | R$ 2.500 | 100 | 6.000 | 6.000 | 5 | 1 |

Excedentes por unidade acima da franquia (Essencial / Plus / UP): login R$ 15 / 12 / 10; senha e envio de ASO R$ 2,00 / 1,50 / 1,00; painel R$ 100 e unidade R$ 500 em todos.

- No Individual só conta a franquia do módulo contratado: no de Filas os envios de ASO não são cobrados, e no de ASO as senhas não são cobradas.
- Implantação (Combo R$ 2.600, Individual R$ 1.500) é paga uma vez e não aparece na tela.
- Suporte 8x5 (8h às 17h, dias úteis) está incluso. Integrações, customizações, treinamentos extras e deslocamento são orçados à parte.
- Valor do mês = mensalidade (a negociada em `valor_mensal` ou a da tabela) + soma dos excedentes.

## De onde vem cada número

Medido em `src/lib/consumo-siga.ts`, só na unidade logada:

| Item | Origem | Regra |
|---|---|---|
| Senhas | `atendimentos` | senhas emitidas no mês (`created_at`), todos os status |
| Envios de ASO | `pacientes_assinatura_logs` | ações `ENVIADO` (assinado), `ENVIADO_DIRETO` e `REENVIAR-ASO`: cada uma é um e-mail de ASO à empresa. `PENDENCIA_ENVIADA` (justificativa) não conta. O log existe desde outubro/2026 |
| Logins | `profiles` | usuários ativos hoje, sem os papéis `painel` e `totem` (equipamentos) |
| Painéis | contrato ou `profiles` | `contratos_siga.paineis_em_uso`; se vazio, os logins ativos de papel `painel` |

Logins e painéis são a posição de hoje, porque o banco não guarda o histórico deles. O histórico de 6 meses usa esses mesmos valores em todos os meses.

A franquia de unidades é do contrato inteiro e não aparece na tela, que olha uma unidade só.

## Contrato por cliente

Script em [`sql/migracoes/2026-12-18_contratos_siga.sql`](sql/migracoes/2026-12-18_contratos_siga.sql) (**ainda não aplicado**):

- tabela `contratos_siga`: `cliente`, `modalidade` (`combo`, `filas`, `aso`), `plano` (`essencial`, `plus`, `up`), `inicio`, `paineis_em_uso`, `valor_mensal`, `ativo`;
- coluna `unidades.contrato_siga_id`, que liga as unidades ao contrato;
- leitura só de admin; a gravação é pelo SQL (comercial/TI). Não há tela de cadastro.

Sem o script, ou se a unidade não tem contrato, a tela **simula**: começa no plano de menor custo para o consumo do mês.

## Tela

- **Cabeçalho:** unidade logada, mês e atualizar.
- **Contrato:** modalidade e plano. Mudar os dois só simula, nada é gravado. "Voltar ao contratado" desfaz a simulação.
- **Cards (senhas, envios de ASO, usuários, painéis):** quanto a unidade pode consumir (a franquia), quanto já usou, quanto resta ou quanto passou, e, no mês corrente, a previsão de fechamento (ritmo dos dias decorridos levado ao mês inteiro). Item fora do módulo contratado aparece como não incluso.
- **Franquia × consumo:** franquia, usado, barra de consumo, disponível, previsão, excedente e valor por item. Na barra, o preenchido é o usado, a faixa clara é a previsão até o fim do mês, o traço é a franquia e o que passa dele fica vermelho. Verde até 80%, laranja até 100%, vermelho acima. No rodapé: mensalidade, excedentes e total (ou previsão) do mês.
- **Comparação de planos:** o mesmo consumo (no mês corrente, a previsão) em cada plano, marcando o atual e o de menor custo. Clicar no plano simula.
- **Senhas e envios de ASO por mês:** gráfico dos últimos 6 meses com a linha da franquia do plano.
- **Histórico financeiro:** senhas, envios, mensalidade, excedentes e total de cada mês.
