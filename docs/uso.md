# Guia funcional resumido

## Recepção

A senha é gerada e impressa pelo aplicativo Java da recepção. Em **Chamada de Senhas**:

1. ative o guichê informando o número e o seu nome;
2. chame a senha (o painel de TV anuncia); se o paciente não vier, marque **Não Atendido** e chame de novo depois;
3. importe a ficha do SOC pelo número sequencial ou pelo PDF;
4. confira dados e exames e salve;
5. clique em **Finalizar** para encaminhar o paciente às especialidades (a contagem pode ser cancelada).

Acompanhe os indicadores de status antes de criar um atendimento, para evitar duplicidade. O cancelamento de atendimento é feito apenas na recepção.

## Especialista

Abra **Filas**, escolha a especialidade, informe sala e profissional e atenda os pacientes na ordem e prioridade exibidas. Só ficam disponíveis para chamada os pacientes liberados pelas etapas anteriores. A identificação de sala e profissional vale por uma hora e é pedida de novo a cada login.

No módulo ASO, o especialista atua na fila **Assinar**: confirma a assinatura ou registra pendência com justificativa.

## Operador

Opera relatórios, grupos e o módulo ASO conforme permissão. Em **Gestão de ASO**, acompanha prazos e libera ASOs montados. Em **Assinatura e Envio**, envia os ASOs assinados e as pendências registradas; se o especialista marcou por engano, **Voltar** devolve o ASO à fila Assinar.

## Painel

O perfil totem abre direto o autoatendimento (`/totem`), para o funcionário registrar a chegada pelo CPF. O perfil painel acessa a exibição de chamadas na TV. A voz (anúncio do andar e do térreo) é configurada em **Configurações do Painel**.

## Administrador

Gerencia usuários, unidade, salas, profissionais, grupos, painel, especialidades e exames (Kanban) e dashboards. Alterações de cadastros afetam a operação em tempo real.

## E-mail de faltas às empresas

Em **Relatórios > Agendamentos**, carregue o período, aplique os filtros e clique em **Enviar faltas por e-mail** (admin e operador). Confira os destinatários, ajuste o assunto e a mensagem, veja a prévia, marque uma ou mais empresas e envie. O envio não pode ser desfeito. Se aparecer **Sem confirmação**, confira na conta de cópia se o e-mail saiu antes de reenviar.

## Modelos de e-mail, assinatura e SMTP

Em **Configurações > E-mails** (só admin), altere os textos enviados às empresas, a assinatura corporativa e o cadastro do servidor de envio (ainda não usado: os e-mails saem pela conta do n8n). **Voltar ao texto padrão** desfaz a personalização de um modelo. Clique em **Salvar** para valer.

## Ações em massa

Confira o filtro, os itens selecionados e a quantidade indicada no botão. Em pendências de ASO, preencha a justificativa de cada paciente. Aguarde a mensagem de sucesso antes de atualizar ou sair da tela.

Para o passo a passo detalhado de ASO, consulte `Manual_do_Usuario_Gestao_de_ASO.docx`.
