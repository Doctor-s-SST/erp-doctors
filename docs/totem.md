# Totem de autoatendimento

O funcionário digita o CPF no totem e o atendimento é registrado com o nome dele, sem senha impressa: o painel chama pelo nome. Agendado com a ficha do dia (ou com a ficha criada pelo totem no SOC) vai direto às especialidades; os demais casos ficam aguardando a recepção, que também chama pelo nome.

## Fases

| Fase | Situação | Conteúdo |
|---|---|---|
| 1 | feita | tela `/totem`, perfil `totem`, agendado com ficha do dia vai direto às salas, demais casos registrados com o nome para a recepção, aviso do documento com foto |
| 3 | feita (falta validar no SOC) | ficha nova pelo `incluirPedidoExame` para o agendado sem ficha do dia e cadastro por CPF no SOC para encaixe, pelo fluxo n8n `totem_soc` |
| 2 | a fazer | avaliação psicossocial: riscos críticos por empresa, formulário próprio aberto por QR code e bloqueio da chamada nas salas até a resposta (falta o formato dos riscos na importação da ficha) |

## Acesso e configuração

- Perfil `totem` (Configurações > Usuários). O login leva direto a `/totem`; o proxy libera a rota para `admin` e `totem`. A tela fica em `(full-width-pages)`, sem menu, cabeçalho ou chat, em tema claro, para o modo quiosque do navegador.
- Sem toque, volta ao início em 45 s (20 s na tela de resultado).
- Configurações > Integrações:
  - **Código do médico da ficha** (`integracao_soc.codigo_medico_ficha`, migração `2026-12-11_totem.sql`): médico das fichas criadas pelo totem. Vazio = sem médico, o que exige "Permite Ficha Clínica sem Médico" no SOC;
  - Exporta Dados **Cadastro de funcionário por CPF (Busca avançada)**, identificador `cadastro_funcionario_cpf`, **Exames do Funcionário**, identificador `exames_funcionario`, e **Convocação de Exames**, identificador `convocacao_exames` (cadastrado na empresa principal), com código e chave da tela 733;
  - card **Resultado de Exames**: URL do WSDL do web service (`ws_urls.resultado_exames`).
- Configurações > Unidade > **Totem** (migração `2026-12-14_totem_exames.sql`): **antecedência** em meses para antecipar exames (`unidades.totem_meses_antecedencia`, padrão 1, de 0 a 24) e **exames padrão**, que entram sempre (`unidades.totem_exames_padrao`, código SOC ou parte do nome, sem acento/maiúscula; padrão `clínico`); **data de resultado**: preencher ou não no SOC (`unidades.totem_gravar_data_resultado`, padrão ligado) e **exames sem data de resultado** (`unidades.totem_exames_sem_data_resultado`, mesma regra de código ou nome; ex.: clínico) (migração `2026-12-14_totem_alertas.sql`).
- Servidor do ERP: variável `N8N_WEBHOOK_TOTEM_URL` com a URL do webhook do fluxo `totem_soc` (`docs/n8n/totem_soc.json`). Sem ela, o totem não chama o SOC: agendado sem ficha do dia e encaixe ficam para a recepção (encaixe sem dados vai ao balcão).

## Fluxo

Toda a regra roda no servidor, na rota `POST /api/totem` (`src/lib/totem.ts`), com a sessão do usuário do totem (RLS da unidade). A tela recebe apenas o primeiro nome e os nomes das salas; o motivo de cada desvio só vai para o log do servidor e para a resposta da API.

1. **Consultar** (`acao: "consultar"`, nada é gravado): valida os dígitos do CPF e procura em `agendamentos` a unidade, a data de hoje (São Paulo) e `removido_soc_em` nulo. Responde `agendado` (com o primeiro nome), `encaixe` (fora da agenda) ou `ja_registrado` (agendamento já ligado a um atendimento). O funcionário confirma a chegada, normal ou preferencial.
2. **Confirmar** (`acao: "confirmar"`):
   - **Agendado: a ficha de hoje já existe?** Consulta no SOC o Pedido de Exame do dia do funcionário (`fichas_do_dia` no `totem_soc`, com o Exporta Dados `pedido_exame`, o mesmo da sincronização de agendamentos). Havendo, importa a mais recente pelo workflow da recepção (`extracao_aso_sequencial`). Sem a consulta (fluxo não configurado ou falha), usa o sequencial guardado na agenda, que pode ser de outro dia: nesse caso exige um exame com a data de hoje.
   - **Agendado sem ficha de hoje**: cria a ficha no SOC (`incluir_pedido`) com empresa e funcionário do agendamento, data de hoje, médico das Integrações e o tipo de exame do `tipo_compromisso` da agenda (mesmos códigos do pedido: 1 Admissional, 2 Periódico, 3 a 5, 10, 12, 13, 14, 20 e 900–999; a documentação do Exporta Dados da agenda traz 1 e 2 trocados; outro tipo vai para a recepção). Os exames usam dois Exporta Dados. **Exames do Funcionário** (`exames_funcionario`) traz todos os exames do funcionário pelos riscos; entram os marcados para o tipo de exame (`aplicacaoExameAdmissional`, `...Periodico`, `...RetornoTrabalho`, `...MudancaFuncao`, `...Demissional`), como no ASO Rápido. No **admissional** entram todos. Nos demais tipos, o fluxo consulta a **Convocação de Exames** (`convocacao_exames`: empresa principal, `empresaTrabalho` = empresa do agendamento, `funcionarios` = o código, `periodo` = mês atual + antecedência, `selecao` 1 = não realizados do período + atrasados, `periodicosNuncaRealizados` 1, os demais 0) e, dos exames do funcionário, entram: os **exames padrão** da unidade (ex.: clínico), os **pendentes na convocação**, os **nunca feitos** (sem `dataRefazerExame`) e os **vencidos ou a vencer até o fim do mês da antecedência** (igualar vencimentos: com 5 meses em dezembro, entra o que vence até maio). No periódico, exame pendente na convocação que não esteja no Exames do Funcionário também entra. Os demais ficam de fora e voltam em `exames_vigentes`. Sem a Convocação (ED não cadastrado ou falha), o filtro segue só pela data de refazer e o motivo volta em `aviso_convocacao`. Se nenhum exame sobrar, a ficha não é criada e o atendimento fica para a recepção. O SOC não aceita o pedido sem exames (SOC-210). A ficha nova **não** passa pela importação por sequencial (`extracao_aso_sequencial`, que só acha fichas com data de resultado nos exames): o totem a monta com o sequencial devolvido, os dados da agenda, o cadastro do SOC por CPF (`cadastro_cpf`: setor, cargo, nascimento e empresa) e os exames enviados no pedido; RG e CNPJ ficam em branco. Com sala para os exames, vai direto a `AGUARDANDO_EXAMES`. Em seguida o fluxo grava no SOC a data de resultado de hoje em cada exame (`resultadoExamesPorFuncionarioFicha`, como no ASO Rápido), se a opção estiver ligada na unidade e menos os exames da lista sem data (voltam em `exames_sem_data`); falha nessa etapa não impede o atendimento e volta em `falhas_resultado`.
   - **Ficha completa** (CPF igual ao digitado e exames cadastrados ligados a especialidades) não passa pela recepção:
     `gerar_senha_novo` (guichê `TOTEM`, atendente `Totem`) → `registrar_dados_ficha_novo` (exames do dia cadastrados, Triagem e especialidades desses exames, observação "Autoatendimento (totem)") → `finalizar_recepcao_novo`. O atendimento vai a `AGUARDANDO_EXAMES` e entra nas filas; o trigger da ficha liga o agendamento (prioridade de agendado).
   - **Ficha incompleta** (CPF divergente, sem exames cadastrados, tipo de exame desconhecido, falha no SOC, agenda duplicada): registra a ficha só com os dados (da ficha importada ou da agenda) e, se houver, os exames importados, sem especialidades. A observação diz o motivo (ex.: "Autoatendimento (totem): falha ao importar a ficha do SOC"). O atendimento fica `AGUARDANDO_RECEPCAO`, com o nome, e a recepção chama pelo nome.
   - **Alertas para a recepção** (`atendimentos.alertas_totem`, migração `2026-12-14_totem_alertas.sql`): ícone amarelo ao lado do nome na **Chamada de Senhas**, com a lista no tooltip; a tela do totem não mostra. Tipos: `demissional` (inativar o funcionário no SOC), `sem_medico` (ficha importada sem médico responsável pelo PCMSO, como o aviso da recepção, ou ficha criada sem o código do médico em Integrações), `exames_fora_kanban` (exames da ficha não cadastrados ou sem especialidade da unidade; esses exames não vão às salas) e `data_resultado` (exames em que o SOC não gravou a data de resultado). Valem para o atendimento encaminhado e para o que aguarda a recepção. Falha ao gravar o alerta não impede o atendimento.
   - **Fora da agenda (encaixe)**: consulta o cadastro do SOC por CPF (`cadastro_cpf` no `totem_soc`). Encontrado (o primeiro ativo), registra nome, empresa, código, setor, cargo e nascimento como encaixe, aguardando a recepção. Não encontrado ou falha: nada é criado e a tela orienta ir ao balcão.
3. Mensagem da tela:
   - encaminhado, aguardando recepção ou já registrado: "Sente-se e aguarde. Você será chamado pelo seu nome no painel." (encaminhado mostra também as etapas do dia);
   - balcão: "Procure o balcão da recepção para concluir seu atendimento."
   Sempre aparece o aviso de que um documento com foto será pedido na sala.

## Fluxo n8n `totem_soc`

Webhook `POST totem-soc` com autenticação Header Auth (`x-api-key` = `N8N_API_KEY`), resposta pelo node Responder. Lê `integracao_soc`, a antecedência e os exames padrão da unidade (`unidades`) e os Exporta Dados `pedido_exame`, `cadastro_funcionario_cpf`, `exames_funcionario` e `convocacao_exames` da unidade (Supabase, service_role) e faz uma chamada SOAP com WS-Security (Prepara segurança → Crypto → Monta SOAP → HTTP), como o fluxo de agendamentos.

| Ação | Entrada | Chamada ao SOC | Resposta |
|---|---|---|---|
| `fichas_do_dia` | `unidade_id`, `codigo_empresa`, `codigo_funcionario` | Exporta Dados Pedido de Exame (empresa cliente, funcionário início e fim = o código, `paramData` 1, data de hoje) | `{ ok, sequenciais: [...] }` (fichas de hoje, a mais recente por último) |
| `cadastro_cpf` | `unidade_id`, `cpf` | Exporta Dados por CPF (`exportaDadosWs`, `tipoSaida` json) | `{ ok, funcionarios: [{ codigo_empresa, nome_empresa, codigo, nome, cpf, situacao, setor, cargo, data_nascimento }] }` (sem endereço, e-mail ou telefone) |
| `incluir_pedido` | `unidade_id`, `codigo_empresa`, `codigo_funcionario`, `tipo_exame` | 1) Exporta Dados Exames do Funcionário (empresa cliente e funcionário), filtrado pelo tipo; fora do admissional, Exporta Dados Convocação de Exames e filtro de validade (exames padrão, pendentes na convocação, nunca feitos e a vencer na antecedência); 2) `incluirPedidoExame` com esses exames (busca por código SOC da empresa, do funcionário e dos exames, `dataFicha` hoje, médico das Integrações); 3) `resultadoExamesPorFuncionarioFicha`, um exame por vez, com a data de resultado de hoje | `{ ok, sequencial_ficha, exames, exames_vigentes, exames_sem_data, sem_medico, periodo_convocacao, aviso_convocacao, resultados_gravados, falhas_resultado }` |

Falha: `{ ok: false, erro }`. Tipos sem coluna de aplicação (consulta, enfermagem, personalizada etc.) ou sem exame marcado falham e o atendimento fica para a recepção. O parâmetro `empresa` do Exames do Funcionário vai com o código da empresa cliente; se o SOC não devolver nada, troque `EMPRESA_EXAMES` para `'principal'` no node Monta SOAP. O HTTP do pedido não tem nova tentativa automática, para não duplicar a ficha.

## Limitações conhecidas

- O SOC não aceita requisições em paralelo ("limite de invocações simultâneas"); vários totens confirmando ao mesmo tempo podem chamar o web service juntos. A data de resultado vai um exame a cada 1,5 s (o batching do n8n não espera a resposta anterior), com até 3 tentativas e 3 s entre elas no node WS Resultado de Exame; o que ainda falhar vira alerta na recepção.
- O atendimento criado pelo totem não passa por `EM_RECEPCAO`; nos indicadores de tempo da recepção ele não tem duração de guichê.
- O primeiro nome é mostrado para quem digitar um CPF agendado; o totem deve ficar em área supervisionada.
- O perfil `totem`, como os demais, chama as outras rotas de API que só exigem sessão.
- Demissional e ficha sem médico do PCMSO não param mais no totem: com a ficha completa, seguem às salas (a inativação do demissional no SOC fica para a recepção depois).
- A sincronização de agendamentos não grava o sequencial da ficha criada pelo totem; o vínculo com o agendamento é feito pelo trigger da ficha (sequencial ou CPF).
