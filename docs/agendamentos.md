# Agendamentos do SOC

Integração dos agendamentos do SOC com as filas, a recepção e os indicadores do time de agendamento. Hoje o atendimento é por ordem de chegada; com os agendados do dia no banco, as filas passam a considerar o horário agendado e a recepção ganha a lista de agendados e a busca por CPF.

## Fases

| Fase | O que entrega | Situação |
|---|---|---|
| 1. Sincronização | tela Configurações > Integrações (códigos e chaves no banco), tabela `agendamentos`, log `agendamentos_sincronizacoes` e fluxo n8n `sincronizar_agendamentos_soc` | feito (migrações `2026-11-27_integracoes_soc.sql` e `2026-11-27_agendamentos_soc.sql`, nessa ordem; fluxo em `docs/n8n/`) |
| 2. Recepção | troca Fila de senhas \| Agendados do dia, busca de agendado (CPF, nome ou empresa) na ficha e vínculo automático do atendimento com o agendamento | feito (migração `2026-11-27_agendamentos_vinculo.sql`) |
| 3. Filas | opção "Prioridade nas filas" (tempo de espera ou agendados no SOC primeiro) e selo do horário agendado na recepção e nas filas | feito (migração `2026-12-04_prioridade_fila_agendamento.sql`) |
| 4. Indicadores | Dashboard > Agendamentos: comparecimento, não comparecimento, encaixe, pontualidade e aderência ao corpo médico por faixa de horário (ver abaixo) | feito (sem migração) |
| 5. Agenda futura e ocupação | agendados de 4 dias úteis à frente, capacidade da agenda (horários livres do SOC), taxa de ocupação e relatório Agendamentos e Comparecimento | feito (migração `2026-12-16_agenda_vagas.sql`); fluxo publicado no n8n e conferido com o do repositório em 16/12/2026; em outra instalação, seguir "Ativar a agenda futura" |
| 6. Agenda num só Exporta Dados | `compromissos_agenda` no lugar dos dois EDs de agendados: horário também no dia corrente, videochamadas, situação e sequencial da ficha; reservas e segundo horário do mesmo funcionário ocupam a capacidade | código pronto (migração `2026-12-18_agenda_compromissos.sql`); seguir "Trocar para a agenda num só Exporta Dados" |

## Fontes no SOC (Exporta Dados)

Todas pelo web service `ExportaDadosWs` (SOAP). A agenda é pedida em `tipoSaida` xml, como o antigo ED de agendados, que não aceitava json (o SOC responde "Tipo de Retorno Não permitido / definido"); os demais em json. A leitura aceita json, xml e csv. Empresa principal, código do responsável (`codigoResponsavel`), código do usuário do web service na conta do SOC (`codigoUsuario`), username e chave de acesso do WS-Security, URL, usuário Agenda e o código e a chave de cada Exporta Dados ficam no banco, cadastrados em **Configurações > Integrações** (`integracao_soc`, `integracao_soc_exporta_dados`). O fluxo busca cada ED pelo identificador: `compromissos_agenda`, `horarios_livres` e `pedido_exame`.

| Exporta Dados | Parâmetros usados | O que traz | Limite |
|---|---|---|---|
| Compromissos da agenda (por período) | `codigoUsuarioAgenda`, `dataInicial`, `dataFinal` (sem empresa: traz a agenda inteira) | um compromisso por linha, **inclusive do dia corrente**, videochamadas e reservas: empresa, funcionário, nome, CPF, `DATACOMPROMISSO`, `HORAINICIO`, `TIPOCOMPROMISSO`, `SITUACAO` (Atendido / Não Atendido), `CODIGOSEQUENCIALFICHA` | reserva sem funcionário (ex.: "RESERVADO") vem sem `CODIGOFUNCIONARIO` |
| Pedido de Exame | só `empresa` = **código da empresa cliente** (não a principal), `funcionarioInicio` = 1, `funcionarioFim` = 9999, `paramData` = 1, `dataInicio` e `dataFim` (com outros parâmetros, mesmo vazios, o SOC não devolve os pedidos) | `SEQUENCIAFICHA`, empresa, funcionário, CPF, `DATAFICHA`, exames | período de até 30 dias; uma linha por exame |
| Horários livres da agenda | `empresaTrabalho` = empresa principal, `codigoAgenda` = usuário Agenda, `dataInicio`, `dataFim`, `statusAgendaFiltro` = 1 | `empresa`, `nome`, `data`, `horario`, `codigoAgenda`, `nomeAgenda`, `statusAgenda` | período de até 30 dias; uma linha por **vaga livre** (horário repetido = mais de uma vaga); não informa a capacidade nem as vagas ocupadas |

O web service não aceita requisições em paralelo (a integração pode ser desligada pelo SOC). O fluxo faz uma chamada por vez.

## Sincronização (n8n `sincronizar_agendamentos_soc`)

Arquivo para importar: [`docs/n8n/sincronizar_agendamentos_soc.json`](n8n/sincronizar_agendamentos_soc.json) (sem segredos: tudo vem do banco).

1. Roda a cada 30 minutos, das 7h às 17h30, de segunda a sábado (fuso de São Paulo), ou manualmente.
2. Nodes do Supabase leem `integracao_soc` (todas as unidades; a que estiver sem usuário Agenda ou sem o Exporta Dados `compromissos_agenda` ativo fica registrada como `falha_consulta` com o motivo, visível em Integrações) e `integracao_soc_exporta_dados` (ativos).
3. Período: de hoje até **4 dias úteis à frente**, incluindo o fim de semana (constante `DIAS_UTEIS_A_FRENTE`). A agenda traz o horário também do dia corrente: quem é agendado para o próprio dia já chega com horário na execução seguinte.
4. **Monta consultas iniciais** gera, por unidade, uma consulta à agenda do período e uma aos horários livres (30 dias terminando no fim do período, para completar o histórico) → **Loop consultas**.
5. Cada chamada ao SOC, dentro de um loop (lote de 1), passa por: **Prepara segurança** (nonce, created e binário `digestInput`) → **Crypto** (SHA1 em base64 = PasswordDigest) → **Monta SOAP** (envelope com `wsse:Security`, username e PasswordDigest; as chaves não seguem adiante) → **HTTP Request** (`ws_url`, formato de resposta no padrão do node, erro segue adiante; não use "Response Format: Text", que entrega o stream compactado em vez do XML) → **Interpreta resposta** (erro do ED, `faultstring` do WS-Security ou dados) → volta ao loop. O cabeçalho é gerado logo antes de cada envio porque o timestamp vale 1 minuto.
6. **Monta consultas por empresa**: só para os agendados de **hoje** que vieram da agenda sem `CODIGOSEQUENCIALFICHA` (ficha criada fora do compromisso), um **Pedido de Exame por empresa** (parâmetro `empresa` = código da empresa cliente; funcionários 1–9999, que dá para trocar nas constantes `FUNCIONARIO_INICIO`/`FUNCIONARIO_FIM` do node; até 200 por execução). Sem o Exporta Dados `pedido_exame` ativo, segue sem essas consultas. **Há consultas por empresa?** → **Loop por empresa**, com a mesma sequência de nodes.
7. **Monta sincronização** junta tudo, na ordem de data e horário:
   - horário (`HORAINICIO`), tipo, situação (`atendido_soc`: Atendido = sim, Não Atendido = não) e sequencial vêm da agenda; o Pedido de Exame só completa o sequencial que faltar (o da mesma data ou, se não houver, o mais recente até essa data);
   - compromisso com situação de cancelado é ignorado;
   - **horários reservados**: reserva sem funcionário e o segundo horário do mesmo funcionário no mesmo dia (a tabela guarda um agendamento por funcionário e dia) não viram agendado, mas ocupam a vaga; são contados por dia e horário e enviados em `vagas.reservados`;
   - as vagas livres são contadas por dia e horário (`vagas.itens`). Se o Exporta Dados `horarios_livres` não estiver cadastrado e ativo, se a consulta falhar ou se o SOC não devolver nenhuma vaga de hoje em diante, elas não são gravadas e a execução fica com aviso em Integrações (código de agenda errado pareceria agenda 100% cheia).
8. **Gravar sincronização** insere uma linha por unidade em `agendamentos_sincronizacoes`. O trigger chama `sincronizar_agendamentos`, guarda o resultado e descarta a lista recebida; depois grava as vagas com `sincronizar_vagas_agenda` (falha nas vagas não desfaz os agendamentos e aparece em `resultado.erro_vagas`). Se a consulta da agenda da unidade falhar (ou não estiver configurada), a linha fica como `falha_consulta` e nada é gravado. As últimas execuções aparecem em Configurações > Integrações.

WS-Security é o padrão em todas as chamadas (username e chave de acesso de Integrações). A coluna `integracao_soc.ws_security` (fora da tela) desliga o cabeçalho, se algum dia for preciso.

Para ativar: rodar as duas migrações; em Configurações > Integrações, preencher URL do web service, empresa principal, usuário Agenda (ex.: 9010 na Praia Grande) e código e chave dos Exporta Dados do grupo Agendamentos (`compromissos_agenda`, `horarios_livres` e `pedido_exame`); importar o fluxo, escolher a credencial do Supabase (service_role) nos três nodes do Supabase e executar manualmente uma vez.

Os demais Exporta Dados do sistema estão em [integracoes.md](integracoes.md).

### Ativar a agenda futura

Nesta ordem:

1. Rodar a migração `2026-12-16_agenda_vagas.sql` (o fluxo antigo continua funcionando com ela; o fluxo novo falha sem ela, porque envia a coluna `vagas`).
2. Publicar a versão do sistema. Antes do passo 4, a capacidade aparece como "—".
3. Em Configurações > Integrações, preencher código e chave de **Horários Livres da Agenda** (`horarios_livres`).
4. Importar de novo `docs/n8n/sincronizar_agendamentos_soc.json`, escolher a credencial do Supabase nos nodes do Supabase, desativar o fluxo antigo e executar uma vez manualmente. A primeira execução demora mais (até 300 consultas de horário, uma por vez).
5. Conferir um dia na tela do SOC: total de vagas da grade = vagas livres + agendados + reservados. Conferir também, à tarde, se os horários livres de hoje que já passaram continuam vindo do SOC; se não vierem, a capacidade do dia diminui ao longo do dia.

### Trocar para a agenda num só Exporta Dados

O fluxo de 18/12/2026 troca os dois Exporta Dados de agendados (`agendados_agenda`, sem horário e sem videochamadas, e `agendamentos_funcionario`, só datas futuras e uma consulta por funcionário) por `compromissos_agenda`. Nesta ordem:

1. Rodar a migração `2026-12-18_agenda_compromissos.sql` (reservados na capacidade; o fluxo atual continua funcionando com ela).
2. Publicar a versão do sistema.
3. Em Configurações > Integrações, preencher código e chave de **Listagem de compromissos de funcionários**.
4. Importar de novo `docs/n8n/sincronizar_agendamentos_soc.json`, escolher a credencial do Supabase nos três nodes, desativar o fluxo antigo e executar uma vez manualmente. Conferir em Integrações a última execução e, no dashboard, o total do dia contra a agenda do SOC.
5. Depois de validado, excluir em Integrações os cadastros `agendados_agenda` e `agendamentos_funcionario`, que passam a aparecer no grupo "Outros" (nenhum módulo usa).

O código do agendamento (`codigo_agendamento`) é lido das colunas `CODIGOAGENDAMENTO`; se o SOC devolver com outro nome, fica vazio, sem afetar o resto.

## Tabela `agenda_vagas`

Uma linha por unidade e dia consultado: `vagas_livres` (total), `por_horario` (`{"13:40": 1}`), `reservados` e `reservados_por_horario` (horários ocupados sem agendado próprio) e `sincronizado_em`. Dia com zero vagas = agenda cheia ou sem grade; dia sem linha = nunca consultado.

- **De hoje em diante**, cada sincronização regrava o dia. Depois que o dia passa, vale a última gravação feita nele.
- **Dias passados** só são completados se ainda não tiverem linha, e se houver agendamentos sincronizados no dia; dia sem nenhuma vaga livre entra com zero, ou seja, agenda cheia (recupera o histórico desde o início da sincronização, até 30 dias).

A capacidade não é gravada: é sempre **vagas livres + agendados que continuam na agenda** (`removido_soc_em` nulo) **+ reservados**, calculada em `lib/agenda-vagas.ts`; as vagas ocupadas são agendados + reservados. Encaixe marcado na agenda do SOC fora da grade conta como agendado e aumenta a capacidade.

## Tabela `agendamentos`

Uma linha por unidade, data, empresa e funcionário. Guarda só o necessário para a fila e os indicadores: sem e-mail, telefone, endereço ou RG.

| Campo | Origem / uso |
|---|---|
| `data`, `horario`, `codigo_agendamento`, `atendido_soc` | agenda (`DATACOMPROMISSO`, `HORAINICIO`, `CODIGOAGENDAMENTO`, `SITUACAO`) |
| `codigo_empresa`, `nome_empresa`, `codigo_funcionario`, `nome`, `cpf`, `tipo_compromisso` | agenda (`TIPOCOMPROMISSO`: 1 é Admissional e 2 é Periódico; a documentação do SOC traz os dois trocados) |
| `sequencial_ficha` | agenda (`CODIGOSEQUENCIALFICHA`); se vier vazio, Pedido de Exame |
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

Tela: **Dashboard > Agendamentos** (admin), com os mesmos filtros de período do dashboard (diário, período, mensal). Cálculo no navegador (`lib/indicadores-agendamento.ts`, tela `dashboards/atendimento/components/AgendamentosDashboard.tsx`) a partir de `agendamentos`, `atendimentos`, `atendimento_exames` e `agenda_vagas` da unidade; sem função nova no banco. Fuso de São Paulo.

| Indicador | Cálculo |
|---|---|
| Horários disponíveis | capacidade da agenda: vagas livres + agendados que continuam na agenda + reservados, somando só os dias com consulta de vagas (o card avisa quantos dias com agendados ficaram de fora) |
| % Adesão à agenda / Taxa de ocupação | (agendados que continuam na agenda + reservados) ÷ horários disponíveis, nos mesmos dias. Encaixes não entram |
| Agendados | agendamentos do período na agenda do SOC (os que saíram da agenda, mas o paciente veio, também contam) |
| Compareceram | agendados com atendimento vinculado |
| Faltas | agendados de dias já encerrados sem atendimento; os de hoje (ou futuros) ainda sem chegada ficam como **pendentes**, fora das taxas (o card mostra quantos de hoje já passaram do horário + 15 min sem chegar) |
| % Comparecimento / % Não comparecimento | compareceram ÷ (compareceram + faltas) / faltas ÷ (compareceram + faltas) |
| % Encaixe | atendimentos não cancelados sem agendamento vinculado ÷ atendimentos não cancelados |
| Agendados no dia | agendados cuja primeira sincronização foi no próprio dia do agendamento (registros antigos sem essa data: os que ficaram sem horário) |
| Cancelados / remarcados | saíram da agenda do SOC (`removido_soc_em`) e o paciente não veio. Com 4 dias úteis de antecedência, cancelamentos que antes não eram vistos passam a contar |
| Pontualidade | chegada (emissão da senha) − horário agendado: adiantado (mais de 15 min antes), no horário (±15 min), atrasado (mais de 15 min depois) |
| Aderência ao corpo médico | por faixa de hora, médias por dia: agendados (pela hora agendada), chegadas (emissão da senha), **Atendendo** = profissionais diferentes que iniciaram algum exame na faixa (`atendimento_exames.profissional`/`iniciado_em`) e **agendados por profissional** = agendados ÷ atendendo (vazio se ninguém atendeu), em dois gráficos de barras com o mesmo eixo de horários (demanda: agendados × chegadas; carga: agendados por profissional, com barra mais escura nas faixas mais carregadas, "sem prof." em vermelho quando agendados chegaram e ninguém atendeu, e os números na dica ao passar o mouse) e na tabela ao lado. A escala cadastrada dos profissionais não entra no indicador. Médias e percentuais da aba são arredondados para inteiros |

**Próximos dias** (`ProximosDias.tsx`), logo abaixo dos cards: taxa de ocupação, agendados, capacidade e vagas livres de hoje e dos 4 próximos dias úteis (fim de semana só se tiver agenda). Segue o turno, mas não o período do dashboard.

Turno (filtro do topo do dashboard): vagas livres pelo horário; agendamento pelo horário agendado (sem horário, pela chegada; sem os dois, só no Dia todo), atendimento pela emissão da senha; as faixas ficam em 06h–11h (manhã) ou 12h–19h (tarde).

Recortes: gráfico por dia com duas barras (horários disponíveis ao lado de compareceram, faltas, pendentes e encaixe empilhados) e tabelas por empresa (com busca) e por tipo de compromisso, ordenáveis por coluna, com barra de distribuição (vieram, faltas, pendentes), linha de total e não comparecimento colorido (até 10% verde, até 20% âmbar, acima vermelho). Os indicadores valem a partir do início da sincronização; períodos anteriores aparecem só com encaixes.

## Relatório Agendamentos e Comparecimento

Menu **Relatórios > Agendamentos** (`/sistema-filas/relatorios/agendamentos`; mesmos perfis do relatório de atendimento) ou botão "Relatório analítico" do dashboard, que abre com o mesmo período. Código: `relatorios/agendamentos/`, `lib/relatorio-agendamentos.ts` e `lib/relatorio-agendamentos-excel.ts`.

- **Padrão:** mesmo visual e uso do relatório de atendimento. Escolher o período e clicar em **Carregar Dados**; os demais filtros agem na hora sobre o que foi carregado. Pelo atalho do dashboard, já abre carregado.
- **Filtros:** período (hoje, ontem, últimos 7, 15 ou 30 dias, próximos 7 dias ou personalizado), horário (manhã/tarde pelo horário agendado; sem horário, pela chegada), empresa e tipo de atendimento (tipo de compromisso do SOC), com várias escolhas, situação e busca por nome, código do funcionário, sequencial ou senha. As listas de empresa e de tipo só trazem o que existe nos demais filtros (em Falta, só empresas com falta), e **Selecionar todas** marca o que está na lista, respeitando a busca dela. Os índices seguem os filtros.
- **Situação:** Compareceu (atendimento vinculado), Falta (dia encerrado sem atendimento), Pendente (hoje ou dia futuro) e Cancelado / remarcado (saiu da agenda e não veio).
- **Índices:** % comparecimento e % falta sobre compareceram + faltas; cancelados ficam fora dos agendados.
- **Agrupar por:** sem agrupar, lista analítica (um agendamento por linha); ou resumo por empresa, tipo ou dia. Todas as colunas das tabelas são ordenáveis pelo cabeçalho; linhas sem chegada ou sem índice ficam no fim. Filtrar por situação restringe também os índices.
- **Imprimir:** lista analítica ou o resumo agrupado que estiver na tela, na mesma ordem.
- **Excel:** abas Analítico, Por empresa, Por tipo e Por dia, com os filtros aplicados.
- Encaixes (atendimentos sem agendamento) não entram: estão no dashboard e no relatório de atendimento. CPF não é exibido nem exportado.

### Enviar faltas por e-mail

Botão **Enviar faltas por e-mail** do relatório, só para admin e operador. Usa as linhas em **Falta** dos filtros aplicados, agrupadas por empresa. Código: `relatorios/agendamentos/EnviarFaltas.tsx`, `lib/faltas-email.ts`, `lib/faltas-excel.ts`, rota `POST /api/faltas-email` e fluxo `enviar_faltas_email`.

- **Destinatários:** ao abrir, busca no SOC os contatos de cada empresa, uma por vez (Exporta Dados `emails_empresa`, com o perfil de contato de faturamento de Integrações). Vale o critério do envio de ASO: primeiro e segundo e-mail de todos os contatos do perfil, sem repetir. Os endereços podem ser corrigidos na tela, só para aquele envio; empresa sem e-mail não pode ser selecionada até que um seja digitado.
- **Envio:** para uma, várias ou todas as empresas, uma por vez, com a situação de cada uma na lista. "Todas" não inclui quem já tem falta do período comunicada; essas podem ser marcadas uma a uma.
- **Texto:** começa pelo modelo e leva a assinatura de Configurações > E-mails ([emails.md](emails.md)). Assunto e mensagem editáveis, com prévia. `{empresa}`, `{periodo}` e `{quantidade}` são trocados pelos dados de cada empresa. O texto alterado vale enquanto a janela estiver aberta.
- **Anexo:** Relatório Analítico de Faltas em Excel, só com as faltas da empresa (data, horário, funcionário, tipo de atendimento). Também pode ser baixado, por empresa ou completo. Não traz CPF nem valor de cobrança.
- **Remetente, resposta e cópia oculta:** vêm de Integrações; o navegador não os envia.
- **Conferência:** a rota relê as faltas no banco. Se alguma deixou de ser falta, recusa (409) e nada é enviado.
- **Histórico:** `agendamentos_faltas_emails`, uma linha por envio, gravada **antes** de enviar; sem ela, não envia. Situações: `enviando`, `enviado`, `erro` (nada foi enviado) e `sem_confirmacao` (o n8n não respondeu: o e-mail pode ter saído; conferir na cópia oculta antes de reenviar). "Enviado" quer dizer aceito pelo servidor de e-mail; endereço inexistente volta para a caixa do remetente.

Para ativar, nesta ordem:

1. Rodar as migrações `2026-12-17_email_faltas.sql` e `2026-12-17_modelos_email.sql`.
2. Publicar o sistema e, em Configurações > Integrações, preencher o card **E-mail de faltas** (perfil de contato de faturamento, remetente e, se quiser, resposta e cópia oculta) e o código e a chave de **E-mails da Empresa**.
3. Importar `docs/n8n/enviar_faltas_email.json`; escolher as credenciais do Supabase (service_role), da Header Auth `x-api-key` e do SMTP; publicar. A conta SMTP precisa ter permissão para enviar com o remetente cadastrado.
4. Definir `N8N_WEBHOOK_FALTAS_EMAIL_URL` (caminho `/webhook/faltas-email`) no ambiente local e na Netlify.
5. Testar com uma empresa, trocando o destinatário por um endereço próprio.
