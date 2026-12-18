# Integrações com o SOC

O que o sistema consulta no SOC, onde cada item é configurado e o que ainda está fixo nos fluxos do n8n. Levantamento feito nos fluxos publicados em 16/12/2026.

A configuração é por unidade, em **Configurações > Integrações** (só admin). Chaves e senha ficam no banco, nunca em código ou documentação. Na tela, a lista vem de `configuracoes/integracoes/catalogo.ts`; o quadro **Situação por módulo** mostra o que falta preencher: não testa a conexão nem indica se o fluxo já lê a tela (ver a tabela abaixo).

## Situação dos fluxos

| Fluxo do n8n | Módulo | Lê Integrações? |
|---|---|---|
| `sincronizar_agendamentos_soc` | Agendamentos | sim |
| `totem_soc` | Totem | sim |
| `enviar_faltas_email` | E-mail de faltas | sim |
| `importar_ficha_soc` | Recepção e totem | sim; validado com fichas reais em 16/12/2026. Em cada ambiente, vale quando `N8N_WEBHOOK_SEQUENCIAL_URL` aponta para ele |
| `extracao_aso_sequencial` | Recepção e totem | não: substituído pelo de cima; manter até a troca na Netlify |
| `busca_ged_asos` e `consulta_asos_ged` | Gestão de ASO | não |
| `altera_socged_asos` | Gestão de ASO | não |
| `download_ged` | Gestão de ASO | não |
| `identificar_exames`, `extracao_aso_pdf`, `limpa_asos_enviados_banco`, relatórios, indicadores e `consultar_relatorio` | vários | não consultam Exporta Dados |

"Não" quer dizer que empresa principal, responsável, usuário, senha, código e chave estão escritos nos nodes. Nesses módulos, preencher a tela ainda não muda nada, e o fluxo só atende a um cliente.

## Exporta Dados

| Identificador | Exporta Dados | Usado em | `empresa` e parâmetros |
|---|---|---|---|
| `exames_ficha` | Exames da Ficha | Recepção, totem | principal; `sequencialFicha` |
| `aso_ficha` | ASO da Ficha | Recepção, totem | principal; `empresaTrabalho`, `listaSequencialFicha` |
| `aso_exames` | ASO com Exames | Recepção, totem, ASO | **empresa cliente**; `funcionarioInicio` e `funcionarioFim` vazios, `pFuncionario` 1, `funcionario`, `dataInicio`, `dataFim`, `pDataIncAso` 3, `tpExame` 1 a 6 |
| `empresa_por_codigo` | Cadastro de Empresas, uma empresa | Recepção, totem | principal; `empresafiltro`, `subgrupo`, `socnet`, `mostrarinativas` |
| `compromissos_agenda` | Listagem de compromissos de funcionários | Agendamentos | ver [agendamentos.md](agendamentos.md); substitui `agendados_agenda` e `agendamentos_funcionario`, que ficam em "Outros" até serem excluídos |
| `pedido_exame` | Pedido de Exame | Agendamentos, totem, ASO | ver [agendamentos.md](agendamentos.md) (nos agendamentos, só completa o sequencial que a agenda não trouxer); o fluxo de ASO usa outros parâmetros, e falta confirmar se o código é o mesmo |
| `horarios_livres` | Horários Livres da Agenda | Agendamentos | ver [agendamentos.md](agendamentos.md) |
| `cadastro_funcionario_cpf`, `exames_funcionario`, `convocacao_exames`, `riscos_funcionario` | | Totem | ver [totem.md](totem.md) |
| `empresas_ativas` | Cadastro de Empresas, todas (outro Exporta Dados) | ASO | principal; sem filtros |
| `documentos_ged` | Documentos do GED | ASO | **empresa cliente**; `codigoTipoSocged` 13 (ASOs pendentes), 14 (resultado de exames) ou 17 (ASOs assinados e/ou enviados) |
| `emails_empresa` | E-mails da Empresa | ASO, e-mail de faltas | principal; `empresaTrabalho`, `codigoPerfil` (ASO: 2, fixo no fluxo; faltas: `faltas_email_perfil`). Usa `primeiroEmail` e `segundoEmail` de todos os contatos |

Identificador novo não exige migração. Para o sistema usar mais um: incluir em `catalogo.ts`, ler pelo identificador no fluxo e acrescentar nesta tabela.

## Códigos e e-mails por módulo

Em `integracao_soc.parametros` (migração `2026-12-17_email_faltas.sql`), um card por módulo na tela. A lista vem de `PARAMETROS`, em `catalogo.ts`; parâmetro novo não exige migração. Não guardar segredos aqui: os valores voltam para a tela.

| Chave | Uso | Hoje no fluxo | Lido pelo fluxo? |
|---|---|---|---|
| `ged_tipo_busca` | SOCGED: ASOs pendentes; lido por `busca_ged_asos` | 13 | não |
| `ged_tipo_consulta` | SOCGED: pasta de resultado de exames; lida por `consulta_asos_ged` | 14 | não |
| `ged_tipo_assinado` | SOCGED: pasta de ASOs assinados e/ou enviados; `altera_socged_asos` grava ao assinar e busca nela o anexo do e-mail | 17 | não |
| `aso_email_perfil` | perfil dos contatos que recebem o ASO e a pendência | 2 | não |
| `aso_email_remetente`, `aso_email_contato`, `aso_email_copia` | remetente, contato citado no texto e cópia oculta (hoje, uma conta Gmail) | fixos nos nodes | não |
| `faltas_email_perfil` | perfil de faturamento dos contatos | — | sim |
| `faltas_email_remetente`, `faltas_email_resposta`, `faltas_email_copia` | remetente, "responder para" (vazio = remetente) e cópia oculta | — | sim |

Os de ASO ficam cadastrados para quando os fluxos forem refeitos: até lá, mudá-los na tela não muda o envio. A exceção é `aso_email_contato`, que o sistema usa em `{contato}` nos modelos de ASO ([emails.md](emails.md)).

Textos, assinatura e servidor SMTP ficam em **Configurações > E-mails**.

## Outros web services

Só a URL do WSDL, em `integracao_soc.ws_urls`.

| Identificador | Uso | Lido pelo fluxo? |
|---|---|---|
| `resultado_exames` | totem: cria a ficha | sim |
| `aso` | totem: grava o ASO | sim |
| `socged` | ASO: altera o documento no GED | não |
| `download_arquivos` | ASO: baixa o arquivo do GED | não |

## Importação da ficha pelo sequencial

`POST /api/importar-ficha-sequencial` e o totem enviam `{ sequencial, unidade_id }` para `N8N_WEBHOOK_SEQUENCIAL_URL`. O fluxo antigo ignora a unidade; o novo, [`importar_ficha_soc`](n8n/importar_ficha_soc.json), busca por ela a configuração.

Os dois devolvem `{ dados_gerais, riscos, exames }`. Diferenças do novo:

- uma consulta ao SOC por vez (o antigo faz duas em paralelo, o que o SOC não aceita), com WS-Security e até 3 tentativas em falha de conexão;
- ficha sem ASO volta vazia, sem as consultas seguintes;
- erro em JSON `{ erro }`: `422` configuração incompleta ou entrada inválida, `404` ficha não encontrada, `502` falha do SOC. A recepção mostra o motivo só no `422`.

### Trocar o fluxo

1. Em Integrações, grupo **Recepção**, preencher código e chave dos quatro Exporta Dados e salvar. O quadro deve mostrar "Preenchido".
2. Importar `docs/n8n/importar_ficha_soc.json`; escolher a credencial do Supabase (service_role) em **Integração SOC** e **Exporta Dados**, e a Header Auth `x-api-key` no **Webhook**. Publicar. O caminho é outro (`importar-ficha-soc`), então o antigo continua funcionando.
3. No ambiente local, apontar `N8N_WEBHOOK_SEQUENCIAL_URL` para o caminho novo e comparar algumas fichas com o fluxo antigo: com ASO, sem data de resultado e demissional.
4. Mudar a variável na Netlify e publicar de novo. Para voltar, restaurar o valor anterior.
5. Depois de validado, desativar o fluxo antigo e atualizar a tabela de situação.

## Pendências para atender outro cliente

A Gestão de ASO ainda depende de valores fixos. Antes de implantar em outro cliente:

- **Fluxos de ASO** (`busca_ged_asos`, `consulta_asos_ged`, `altera_socged_asos`, `download_ged`): ler Integrações e receber a unidade. As rotas `consulta-asos`, `enviar-asos-concluidos` e `download-documento-ged` ainda não a enviam.
- **Códigos e e-mails de ASO**: os campos já existem na tela (ver "Códigos e e-mails por módulo"), mas os fluxos ainda usam os valores fixos.
- **Redis**: `soc:empresas:ativas`, `soc:empresas:09_15` e `soc:importacao:resultado` são chaves únicas. Com mais de uma unidade, uma sobrescreve a outra; precisam levar o id da unidade.
- **`download_ged`**: há um rascunho no n8n diferente da versão publicada; conferir antes de publicar.
- **Segredos nos nodes**: trocar por credencial do n8n ou por Integrações conforme cada fluxo for refeito.
