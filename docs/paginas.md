# Mapa de páginas

Os perfis abaixo são os liberados pelo proxy de rotas (`ROUTE_PERMISSIONS` em `src/lib/proxy-supabase.ts`), que é o que de fato protege a página. Quando o menu (`AppSidebar.tsx`) mostra a opção para menos perfis, isso está indicado.

## Acesso e tela cheia

| Rota | Perfis | Uso |
|---|---|---|
| `/signin` | todos | login |
| `/signup` | todos | cadastro, quando habilitado |
| `/error-404` | todos | erro 404 |
| `/painel-senhas` | admin, painel | exibição e anúncio das chamadas |
| `/totem` | admin, totem | autoatendimento em tema claro: CPF, agendado com ficha do dia (ou criada no SOC pelo totem) vai direto às salas, demais casos registrados com o nome para a recepção; sem senha: o painel chama pelo nome (ver [totem.md](totem.md)) |

## Filas

| Rota | Perfis | Uso |
|---|---|---|
| `/sistema-filas/senhas-recepcao` | admin, recepcao, especialista, painel | ao lado da troca de visão, contador de pacientes da lista (com os filtros) e ícone de agenda com o número de agendados no SOC na lista (verde quando "agendados primeiro" está valendo); selo do horário agendado no SOC ao lado do nome (depois da ficha; verde com seta = passando à frente), ícone amarelo de **alerta do totem** (demissional, sem médico, exames sem sala no Kanban, data de resultado não gravada, ASO não gravado, formulário psicossocial; ver [totem.md](totem.md)) e prioridade dos agendados conforme a unidade; troca **Fila de senhas \| Agendados do dia** (agendados do SOC de hoje com situação: chegou, aguardando, atrasado, sem horário, saiu da agenda; ver [agendamentos.md](agendamentos.md)); chamar senhas, importar ficha (busca de agendado por CPF, nome ou empresa no topo do diálogo; máscaras de CPF, RG, nascimento e CNPJ só na exibição; o banco recebe os valores sem máscara, como antes), conferir e encaminhar às especialidades; o contador de finalização fica gravado no banco |
| `/sistema-filas/filas` | admin, especialista, recepcao, painel | selecionar especialidade e identificar sala e profissional por uma hora |
| `/sistema-filas/filas/[id]` | admin, especialista, recepcao, painel | acompanhar a fila via SSE, chamar, conferir exames e finalizar a etapa; ícone de agenda com o número de agendados ao lado do contador; selo do horário agendado no SOC ao lado do nome (verde com seta = passando à frente) e, com "Agendados no SOC primeiro" na unidade, entre os que aguardam, os agendados com horário vêm antes, sempre pelo horário, e depois os demais por tempo de espera (ver [agendamentos.md](agendamentos.md#prioridade-nas-filas-fase-3)) |
| `/sistema-filas/kanban` | admin | configurar especialidades (incluindo meta de atendimento e tolerância do farol e "Finaliza junto com" para especialidade vinculada; diálogo em seções Atendimento, Meta de tempo e Ordem e vínculo), exames, ordem e dependências; troca **Kanban \| Fluxo**: o Fluxo (React Flow, `components/kanban/FluxoEspecialidades.tsx`) mostra as especialidades em camadas pela ordem das dependências, com os exames ligados a elas; puxar uma linha entre especialidades cria a dependência, clicar na seta remove, clicar num nó abre o mesmo diálogo; o nó Recepção abre as configurações da recepção (tempo de finalização do encaixe e meta de tempo, as mesmas de Configurações > Unidade > Atendimento); exames ocultos por padrão; passar o mouse numa especialidade destaca o caminho dela (dependências antes e depois, vínculos e recepção) e apaga o resto; posições dos nós ficam salvas no navegador; botões **Modelo** (baixa `modelo_importacao_exames.xlsx` com as colunas Especialidade, Exame e Obrigatório, a lista de especialidades da unidade e instruções) e **Importar** (lê .xlsx/.xls/.csv, mostra a prévia com Novo, Atualizar, Já existe e Erro e só grava ao confirmar; a especialidade precisa existir na unidade, exame repetido na mesma especialidade não é duplicado, novos entram no fim da coluna) — `components/kanban/ImportarExames.tsx` |

## Análise e relatórios

| Rota | Perfis | Uso |
|---|---|---|
| `/dashboards/atendimento` | admin | indicadores do dia, período ou mês; filtro de turno **Dia todo \| Manhã \| Tarde** (manhã antes das 12:00, tarde a partir das 12:00, São Paulo) que vale para todas as abas: Atendimento pela emissão da senha (função `get_dashboard_completo_turno`), Gestão de Produtividade pelo início de cada atendimento e Agendamentos pelo horário agendado (sem horário, pela chegada); o card da especialidade que tem grupos com `exibir_dashboard` ganha o botão "Grupos", que abre um painel lateral com a especialidade dividida por grupo (ex.: Clínico Térreo e Clínico Primeiro Andar): resumo, gráficos e tabela por sala, em qualquer visão; cards das especialidades com **Aguardando** (todos que ainda passam pela especialidade, mesmo na recepção ou em outra sala) e **Disponíveis** (dos aguardando, os que podem ser chamados agora; o oposto do BLOQUEADO da fila), também no painel de grupos; aba **Gestão de Produtividade** com tempo médio por recepcionista e por profissional, farol contra a meta da especialidade, filtro por especialidade e, quando ela tem grupos marcados para o dashboard, por grupo (ex.: Clínico Térreo, Clínico Primeiro Andar ou fora dos grupos), filtro por tipo de exame do atendimento (`atendimentos.tipo_exame`, incluindo "Sem tipo de exame"; vale também para a recepção e entra no nome e no título do Excel), visualização em tabelas ou gráficos, ordenação das tabelas e exportação Excel dos tempos individuais; aba **Agendamentos** com os indicadores do time de agendamento no período (taxa de ocupação de hoje e dos 4 próximos dias úteis, horários disponíveis, agendados, % adesão à agenda, % comparecimento, % não comparecimento, % encaixe, agendados no dia, cancelados/remarcados, pontualidade, gráfico por dia com horários disponíveis ao lado do status dos agendados, atalho para o relatório analítico, agendados × chegadas e agendados por profissional atendendo por faixa de horário e tabelas por empresa, com busca, e por tipo de compromisso, ordenáveis, com barra de distribuição, total e não comparecimento colorido; ver [agendamentos.md](agendamentos.md#indicadores-do-time-de-agendamento-fase-4)) |
| `/sistema-filas/analise-dados/indicadores-mensais` | admin, especialista, recepcao, operador | indicadores por período |
| `/sistema-filas/analise-dados/especialidades` | admin, especialista, recepcao, operador | indicadores por especialidade; oculta no menu |
| `/sistema-filas/relatorios/geral` | admin, painel, recepcao, operador, especialista | relatório de atendimentos |
| `/sistema-filas/relatorios/agendamentos` | admin, painel, recepcao, operador, especialista | relatório Agendamentos e Comparecimento: filtros por período, empresa, tipo de atendimento e situação, índices de comparecimento e falta, lista analítica, agrupamento por empresa, tipo ou dia, todas as tabelas ordenáveis por coluna, Excel e impressão (mesmo padrão do relatório de atendimento); aceita `?inicio=aaaa-mm-dd&fim=aaaa-mm-dd`. Ver [agendamentos.md](agendamentos.md#relatório-agendamentos-e-comparecimento) |
| `/sistema-filas/relatorios/exames-pendentes` | admin, painel, recepcao, operador, especialista | relatório de exames pendentes |

## ASO

| Rota | Perfis | Uso |
|---|---|---|
| `/aso/aso-pendente` | admin, operador, recepcao | sincronização, prazos e liberação |
| `/aso/assinatura-aso` | admin, operador, especialista, recepcao | assinatura, pendências e envios |
| `/aso/prazo-exames` | admin, operador, recepcao | cadastro e importação de prazos; **Modelo Excel** baixa `Modelo_Importacao_Prazos_ASO.xlsx` com os prazos cadastrados e a aba Instruções; **Importar Planilha** (.xlsx/.xls/.csv) mostra a prévia com Novo, Atualizar (com o que muda), Já existe e Erro e só grava ao confirmar, com upsert por (`unidade_id`, `nome_exame`) — `aso/prazo-exames/components/ImportarPrazosExames.tsx` |

No módulo ASO, o especialista acessa apenas Assinatura e Envio. O proxy aplica todas as regras cujo prefixo casa com a rota: `/aso/` libera o módulo e as regras de `/aso/aso-pendente` e `/aso/prazo-exames` restringem essas duas telas.

## Configuração

| Rota | Perfis | Uso |
|---|---|---|
| `/configuracoes/grupos-especialidades` | admin, operador | grupos de especialidades: critério, especialidade da fila, exibir na fila e exibir no dashboard |
| `/configuracoes/painel` | admin | voz do painel: andar e térreo |
| `/configuracoes/integracoes` | admin | web service do SOC (empresa principal, código do responsável `codigoResponsavel`, código do usuário do web service `codigoUsuario`, username e chave de acesso da autenticação WS-Security usada em todas as chamadas, usuário Agenda, código do médico da ficha criada pelo totem; campos sem valor pré-preenchido). Chave salva aparece como "••••1a2b · Salva" com Alterar (abre o campo vazio; cancelar mantém a salva) e Remover (só ao salvar, com Desfazer); cards de outros web services (SOCGED, Download de Arquivos, Resultado de Exames e ASO: só a URL do WSDL, em `ws_urls`) e card de Exporta Dados com a URL do web service Exporta Dados e a lista (nome, identificador, código, chave, ativo); os 15 usados pelo sistema já aparecem, agrupados em Recepção, Agendamentos, Totem e Gestão de ASO, e os cadastrados pela unidade ficam em Outros; no topo, o quadro **Situação por módulo** mostra o que falta preencher e quais fluxos ainda usam valores fixos; chaves e senha nunca voltam para a tela (só "salva …1234"; vazio mantém); mostra as últimas sincronizações de agendamentos. Ver [integracoes.md](integracoes.md) e [agendamentos.md](agendamentos.md) |
| `/configuracoes/salas-profissionais` | admin | salas, profissionais e vínculos; troca **Lista \| Fluxo**: o Fluxo (`components/configuracoes/FluxoSalasProfissionais.tsx`) mostra Profissionais -> Especialidades -> Salas (salas agrupadas por andar, profissionais da recepção ligados à Recepção); puxar uma linha vincula profissional a especialidade ou especialidade a sala, clicar na linha desvincula, clicar num profissional ou sala abre a edição na lista; passar o mouse acende as ligações |
| `/configuracoes/unidade` | admin | abas **Empresa** (dados e identidade da unidade) e **Atendimento** (prioridade nas filas: por tempo de espera ou agendados no SOC primeiro; meta e tolerância da recepção na Gestão de Produtividade , alertas de tempo: ligar/desligar, paciente parado e atendimento prolongado padrão, e tempo de finalização do encaixe na recepção, padrão 30 min) e **Totem** (exames da ficha criada pelo totem: antecedência em meses para antecipar exames a vencer, exames padrão que entram sempre, ex.: clínico, se preenche a data de resultado no SOC, com os exames que ficam sem data, e riscos que exigem o formulário psicossocial, com a consulta dos riscos de um CPF no SOC, de onde o risco entra na lista com um clique); um único Salvar para as três. Ver [totem.md](totem.md) |
| `/configuracoes/users` | admin | usuários, papéis e ativação |
| `/profile` | qualquer usuário logado | perfil; oculto no menu |

No cabeçalho, o admin tem o **sino de notificações** (`components/header/NotificacoesSino.tsx`): a cada minuto gera os alertas de tempo, mostra um aviso no canto da tela em qualquer página quando surge um novo e guarda a lista com marcação de lida. "Limpar" (X no item) e "Limpar todas" tiram a notificação só do sino do próprio usuário. Em Configurações > Unidade > Atendimento escolhe-se quais alertas mostrar (paciente parado, atendimento prolongado na especialidade e na recepção); tipo desmarcado deixa de ser gerado e some do sino. Clicar em "Ver atendimento" no aviso ou no item do sino marca como lida e abre a Chamada de Senhas em `/sistema-filas/senhas-recepcao?atendimento=<id>`: a tela limpa os filtros, rola até a linha e a destaca por alguns segundos.

`/` redireciona conforme o perfil. As rotas demonstrativas herdadas do template foram removidas.

Proxy e menu estão alinhados em todas as rotas. Ao criar ou alterar uma página, mantenha os mesmos perfis nos dois lugares; rotas fora de `ROUTE_PERMISSIONS` ficam acessíveis a qualquer usuário logado.
