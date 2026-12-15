# Agendamentos do SOC

Integração dos agendamentos do SOC com as filas, a recepção e os indicadores do time de agendamento. Hoje o atendimento é por ordem de chegada; com os agendados do dia no banco, as filas passam a considerar o horário agendado e a recepção ganha a lista de agendados e a busca por CPF.

## Fases

| Fase | O que entrega | Situação |
|---|---|---|
| 1. Sincronização | tela Configurações > Integrações (códigos e chaves no banco), tabela `agendamentos`, log `agendamentos_sincronizacoes` e fluxo n8n `sincronizar_agendamentos_soc` | feito (migrações `2026-11-27_integracoes_soc.sql` e `2026-11-27_agendamentos_soc.sql`, nessa ordem; fluxo em `docs/n8n/`) |
| 2. Recepção | troca Fila de senhas \| Agendados do dia, busca de agendado (CPF, nome ou empresa) na ficha e vínculo automático do atendimento com o agendamento | feito (migração `2026-11-27_agendamentos_vinculo.sql`) |
| 3. Filas | opção "Prioridade nas filas" (tempo de espera ou agendados no SOC primeiro) e selo do horário agendado na recepção e nas filas | feito (migração `2026-12-04_prioridade_fila_agendamento.sql`) |
| 4. Indicadores | Dashboard > Agendamentos: comparecimento, não comparecimento, encaixe, pontualidade e aderência ao corpo médico por faixa de horário (ver abaixo) | feito (sem migração) |

## Fontes no SOC (Exporta Dados)

Todas pelo web service `ExportaDadosWs` (SOAP). O ED1 é pedido em `tipoSaida` xml, porque não aceita json (o SOC responde "Tipo de Retorno Não permitido / definido"); os demais em json. A leitura aceita json, xml e csv. Empresa principal, código do responsável (`codigoResponsavel`), código do usuário do web service na conta do SOC (`codigoUsuario`), username e chave de acesso do WS-Security, URL, usuário Agenda e o código e a chave de cada Exporta Dados ficam no banco, cadastrados em **Configurações > Integrações** (`integracao_soc`, `integracao_soc_exporta_dados`). O fluxo busca cada ED pelo identificador: `agendados_agenda` (ED1), `agendamentos_funcionario` (ED2) e `pedido_exame`.

| Exporta Dados | Parâmetros usados | O que traz | Limite |
|---|---|---|---|
| ED1 – agendados por usuário Agenda | `codigoUsuarioAgenda`, `dataInicial`, `dataFinal` | empresa, funcionário, nome, CPF, `DATACOMPROMISSO` (só a data), `TIPOCOMPROMISSO` | não traz a hora |
| ED2 – agendamentos do funcionário | `empresaTrabalho`, `codigoFuncionario`, `tipoBuscaFuncionario` = 1 | `agenda`, `data`, `horario`, `tipo`, `atendido`, `codigoAgendamento` | só agendamentos **futuros**; uma consulta por funcionário |
| Pedido de Exame | só `empresa` = **código da empresa cliente** (não a principal), `funcionarioInicio` = 1, `funcionarioFim` = 9999, `paramData` = 1, `dataInicio` e `dataFim` (com outros parâmetros, mesmo vazios, o SOC não devolve os pedidos) | `SEQUENCIAFICHA`, empresa, funcionário, CPF, `DATAFICHA`, exames | período de até 30 dias; uma linha por exame |

O web service não aceita requisições em paralelo (a integração pode ser desligada pelo SOC). O fluxo faz uma chamada por vez.

## Sincronização (n8n `sincronizar_agendamentos_soc`)

Arquivo para importar: [`docs/n8n/sincronizar_agendamentos_soc.json`](n8n/sincronizar_agendamentos_soc.json) (sem segredos: tudo vem do banco).

1. Roda às 7h, 12h e 17h, de segunda a sábado (fuso de São Paulo), ou manualmente.
2. Nodes do Supabase leem `integracao_soc` (todas as unidades; a que estiver sem usuário Agenda ou sem o ED1 ativo fica registrada como `falha_consulta` com o motivo, visível em Integrações), `integracao_soc_exporta_dados` (ativos) e os agendamentos que já têm horário.
3. Período: de hoje até o próximo dia útil (na sexta, vai até segunda, incluindo o fim de semana). Como o ED2 só devolve agendamentos futuros, o horário é obtido **no dia anterior**; quem é agendado para o próprio dia fica sem horário.
4. **Monta consultas iniciais** gera uma consulta por unidade ao ED1 → **Loop consultas**.
5. Cada chamada ao SOC, dentro de um loop (lote de 1), passa por: **Prepara segurança** (nonce, created e binário `digestInput`) → **Crypto** (SHA1 em base64 = PasswordDigest) → **Monta SOAP** (envelope com `wsse:Security`, username e PasswordDigest; as chaves não seguem adiante) → **HTTP Request** (`ws_url`, formato de resposta no padrão do node, erro segue adiante; não use "Response Format: Text", que entrega o stream compactado em vez do XML) → **Interpreta resposta** (erro do ED, `faultstring` do WS-Security ou dados) → volta ao loop. O cabeçalho é gerado logo antes de cada envio porque o timestamp vale 1 minuto.
6. **Monta consultas por empresa**, a partir do ED1: um **Pedido de Exame por empresa** com agendado (parâmetro `empresa` = código da empresa cliente; funcionários 1–9999, que dá para trocar nas constantes `FUNCIONARIO_INICIO`/`FUNCIONARIO_FIM` do node; até 200 por execução) e um **ED2 por funcionário** com agendamento futuro ainda sem horário (até 300). **Há consultas por empresa?** → **Loop por empresa**, com a mesma sequência de nodes.
7. **Monta sincronização** junta tudo: horário e código do agendamento vêm do ED2; o sequencial da ficha é o da mesma data do agendamento ou, se não houver, o mais recente até essa data.
8. **Gravar sincronização** insere uma linha por unidade em `agendamentos_sincronizacoes`. O trigger chama `sincronizar_agendamentos`, guarda o resultado e descarta a lista recebida. Se o ED1 da unidade falhar (ou não estiver configurado), a linha fica como `falha_consulta` e nada é gravado. As últimas execuções aparecem em Configurações > Integrações.

WS-Security é o padrão em todas as chamadas (username e chave de acesso de Integrações). A coluna `integracao_soc.ws_security` (fora da tela) desliga o cabeçalho, se algum dia for preciso.

Para ativar: rodar as duas migrações; em Configurações > Integrações, preencher URL do web service, empresa principal, usuário Agenda (ex.: 9010 na Praia Grande) e código e chave dos três Exporta Dados; importar o fluxo, escolher a credencial do Supabase (service_role) nos quatro nodes do Supabase e executar manualmente uma vez.

## Tabela `agendamentos`

Uma linha por unidade, data, empresa e funcionário. Guarda só o necessário para a fila e os indicadores: sem e-mail, telefone, endereço ou RG.

| Campo | Origem / uso |
|---|---|
| `data`, `horario`, `codigo_agendamento`, `atendido_soc` | ED1 (data) e ED2 (horário, código, atendido) |
| `codigo_empresa`, `nome_empresa`, `codigo_funcionario`, `nome`, `cpf`, `tipo_compromisso` | ED1 (`TIPOCOMPROMISSO`: 1 é Admissional e 2 é Periódico; a documentação do SOC traz os dois trocados) |
| `sequencial_ficha` | Pedido de Exame |
| `atendimento_id`, `vinculado_em` | vínculo com o atendimento (ver "Vínculo com o atendimento") |
| `removido_soc_em` | o agendamento deixou de vir do SOC (cancelado ou remarcado); volta a nulo se reaparecer |
| `primeira_sincronizacao_em` | quando apareceu pela primeira vez (antecedência do agendamento) |

Na sincronização, horário, código e sequencial já conhecidos não são apagados quando chegam vazios. Leitura: usuários da própria unidade (RLS). Gravação: só a função, pelo n8n.

## Recepção (fase 2)

- **Agendados do dia** (`components/recepcao/AgendadosDoDia.tsx`): troca "Fila de senhas \| Agendados do dia" no topo da Chamada de Senhas. Lista os agendados de hoje com horário, funcionário e CPF, empresa, tipo de compromisso, sequencial (clique copia) e situação: **Chegou** (senha e hora de chegada; clique abre o atendimento na fila), **Aguardando chegada**, **Atrasado** (há quanto tempo), **Sem horário** (agendado no próprio dia) e **Saiu da agenda** (`removido_soc_em`). Filtros por situação com contagem, busca por nome, CPF, empresa ou sequencial, hora da última sincronização; atualiza a cada minuto.
- **Busca de agendado na ficha** (`components/recepcao/BuscaAgendado.tsx`): no topo do diálogo da ficha, digitar CPF, nome ou empresa (3 caracteres ou mais) lista os agendados de hoje. Escolhido um com sequencial, a ficha é importada pela mesma busca por sequencial; sem sequencial, preenche nome, CPF, empresa e código do funcionário. Avisa quando o agendado já está ligado a outra senha.

## Vínculo com o atendimento

Funções `vincular_agendamento_atendimento` e `vincular_agendamentos_pendentes`. O agendamento do dia (mesma unidade e data do atendimento, fuso de São Paulo) é ligado ao atendimento pelo mesmo sequencial da ficha; senão, pelo CPF do paciente; senão, por empresa + código do funcionário. Cada lado é ligado uma vez só.

- Ao salvar a ficha: trigger `tr_vincular_agendamento_atendimento` em `atendimentos` (inserção ou mudança de `paciente_id`/`ficha_sequencial`). Uma falha no vínculo nunca impede gravar a ficha.
- A cada sincronização: o trigger da sincronização liga os atendimentos do período ainda sem vínculo (agendamento que chegou depois do paciente) e grava `vinculados` no resultado.

## Prioridade nas filas (fase 3)

Configuração por unidade em **Configurações > Unidade > Atendimento > Prioridade nas filas** (`unidades.prioridade_fila`):

- **Por tempo de espera** (`chegada`, padrão): todos seguem por tempo de espera (quem chegou primeiro), com ou sem agendamento.
- **Agendados no SOC primeiro** (`agendamento`): entre os que aguardam chamada (recepção: `AGUARDANDO_RECEPCAO` e `NAO_ATENDIDO`; especialidade: `AGUARDANDO`), vêm primeiro os agendados com horário, sempre pelo horário agendado, mesmo que ainda não tenha dado a hora (quem chegou atrasado mantém a vez); depois, os demais por tempo de espera (sem agendamento e agendados sem horário). Exemplo: às 08:33, Matheus (08:40), Thiago (08:50), Rodrigo (09:20) e Vinicius (09:40) ficam nessa ordem, mesmo que Rodrigo espere há mais tempo; Leandro, sem agendamento, vem depois de todos eles. Quem já foi chamado, está em atendimento ou finalizou não é reordenado (`compararPrioridadeAgendamento`).

A ordem é calculada nas telas (Chamada de Senhas e fila da especialidade), só na ordenação padrão (tempo de espera); clicar em outra coluna ordena por ela, como antes. As funções `get_painel_recepcao_novo` e `get_fila_especialidade_novo` (distribuidor SSE) não mudaram. O horário vem de `agendamentos.atendimento_id`, ou seja, só depois do vínculo. Na recepção, a ordem por agendamento vale para quem ainda não foi chamado e já está ligado a um agendamento (vínculo pela ficha, buscando o agendado por nome ou CPF); a senha sem vínculo segue pela chegada. Depois da recepção, segue o status e o tempo de espera. Nas filas das especialidades, todo paciente já passou pela ficha, então a regra vale por completo. Preferencial continua decidido pelos usuários.

Selo ao lado do nome (`components/recepcao/HorarioAgendado.tsx`, dados em `hooks/useAgendamentosFila.ts`, atualizados a cada minuto e quando a fila muda): **verde com seta** = aguardando chamada e passando à frente (modo agendamento, com horário); **cinza** = agendado com horário fora desse caso (já chamado/atendido ou unidade em ordem de chegada); **âmbar** = agendado sem horário. Sem agendamento ligado, não aparece.

Ao lado do contador de pacientes (recepção e filas) fica o **ícone de agenda com o número de pacientes agendados no SOC na lista**. Verde: unidade em "agendados primeiro" com a ordem padrão ativa; cinza: tempo de espera ou ordem por coluna. Passando o mouse: quantos são agendados e quantos estão passando à frente agora. Para conferir no modo agendamento: entre os que aguardam, os selos verdes ficam no topo, em horário crescente, e abaixo deles os demais por chegada. Selos: **verde com seta** "Agendado às 14:20 · passa à frente"; **cinza** "Agendado às 14:00" (já chamado/atendido ou unidade em tempo de espera); **âmbar** "Agendado hoje, sem horário".

## Indicadores do time de agendamento (fase 4)

Objetivo: tirar o agendamento do modo reativo para o proativo, conhecendo o índice de encaixe e de não comparecimento para dimensionar a agenda e ajustá-la ao corpo médico disponível.

Tela: **Dashboard > Agendamentos** (admin), com os mesmos filtros de período do dashboard (diário, período, mensal). Cálculo no navegador (`lib/indicadores-agendamento.ts`, tela `dashboards/atendimento/components/AgendamentosDashboard.tsx`) a partir de `agendamentos`, `atendimentos` e `profissionais` da unidade; sem migração e sem função nova no banco. Fuso de São Paulo.

| Indicador | Cálculo |
|---|---|
| Agendados | agendamentos do período na agenda do SOC (os que saíram da agenda, mas o paciente veio, também contam) |
| Compareceram | agendados com atendimento vinculado |
| Faltas | agendados de dias já encerrados sem atendimento; os de hoje (ou futuros) ainda sem chegada ficam como **pendentes**, fora das taxas (o card mostra quantos de hoje já passaram do horário + 15 min sem chegar) |
| Comparecimento / Não comparecimento | compareceram ÷ (compareceram + faltas) / faltas ÷ (compareceram + faltas) |
| Encaixe | atendimentos não cancelados sem agendamento vinculado ÷ atendimentos não cancelados |
| Agendados no dia | agendados sem horário cuja primeira sincronização foi no próprio dia (o ED2, que traz o horário, não retorna o dia corrente) |
| Cancelados / remarcados | saíram da agenda do SOC (`removido_soc_em`) e o paciente não veio |
| Pontualidade | chegada (emissão da senha) − horário agendado: adiantado (mais de 15 min antes), no horário (±15 min), atrasado (mais de 15 min depois); atraso médio de quem chegou depois do horário |
| Aderência ao corpo médico | por faixa de hora, médias por dia: agendados (pela hora agendada), chegadas (emissão da senha), **Atendendo** = profissionais diferentes que iniciaram algum exame na faixa (`atendimento_exames.profissional`/`iniciado_em`) e **agendados por profissional** = agendados ÷ atendendo (vazio se ninguém atendeu), em dois gráficos de barras com o mesmo eixo de horários (demanda: agendados × chegadas; carga: agendados por profissional, com barra mais escura nas faixas mais carregadas, "sem prof." em vermelho quando agendados chegaram e ninguém atendeu, e os números na dica ao passar o mouse) e na tabela ao lado. A escala cadastrada dos profissionais não entra no indicador. Médias e percentuais da aba são arredondados para inteiros |

Turno (filtro do topo do dashboard): agendamento pelo horário agendado (sem horário, pela chegada; sem os dois, só no Dia todo), atendimento pela emissão da senha; as faixas ficam em 06h–11h (manhã) ou 12h–19h (tarde).

Recortes: gráfico por dia (compareceram, faltas, pendentes e encaixes) e tabelas por empresa (com busca) e por tipo de compromisso, ordenáveis por coluna, com barra de distribuição (vieram, faltas, pendentes), linha de total e não comparecimento colorido (até 10% verde, até 20% âmbar, acima vermelho). Os indicadores valem a partir do início da sincronização; períodos anteriores aparecem só com encaixes.
