# Guia de manutenção

## Onde alterar cada recurso

| Recurso | Arquivos principais |
|---|---|
| menu e papéis | `src/layout/AppSidebar.tsx`, `src/lib/proxy-supabase.ts` |
| sessão em APIs | `src/lib/api-auth.ts`, `src/lib/server-supabase.ts` |
| recepção/emissão | `sistema-filas/senhas-recepcao/page.tsx`; agendados do dia e busca de agendado em `components/recepcao/AgendadosDoDia.tsx`, `components/recepcao/BuscaAgendado.tsx`, `lib/agendamentos.ts` |
| lista de filas | `sistema-filas/filas/page.tsx`, `docs/filas.md` |
| atendimento | `sistema-filas/filas/[id]/page.tsx`, `docs/filas.md` |
| sessão de sala/profissional | `src/lib/fila-session.ts` |
| painel de TV | `painel-senhas/page.tsx`, `configuracoes/painel/page.tsx` |
| salas/profissionais | `configuracoes/salas-profissionais/page.tsx` |
| dashboard | `dashboards/atendimento/page.tsx`, `lib/dashboard-analytics.ts`, `lib/dashboard-grupos.ts` |
| grupos de especialidades | `lib/grupos-especialidades.ts`, `components/grupos/DialogGrupoEspecialidade.tsx`, `docs/filas.md` |
| notificações e alertas de tempo | `components/header/NotificacoesSino.tsx`, `lib/notificacoes.ts`, função `gerar_alertas_tempo`; configuração em `configuracoes/unidade` (aba Atendimento) |
| Fluxo de salas e profissionais | `components/configuracoes/FluxoSalasProfissionais.tsx`, `configuracoes/salas-profissionais/page.tsx` |
| Kanban e Fluxo de especialidades | `components/kanban/KanbanExames.tsx`, `components/kanban/FluxoEspecialidades.tsx` (pacote `@xyflow/react`), `components/kanban/DialogRecepcaoFluxo.tsx`; importação de exames por planilha em `components/kanban/ImportarExames.tsx` (`xlsx-js-style`) |
| gestão de produtividade (antiga gestão de tempo) | `dashboards/atendimento/components/GestaoTempoDashboard.tsx`, `lib/gestao-tempo.ts`, `lib/exportar-gestao-tempo.ts`; meta no `components/kanban/KanbanExames.tsx` |
| turno do dashboard (Dia todo, Manhã, Tarde) | `lib/turno.ts`; `dashboards/atendimento/page.tsx` (escolhe `get_dashboard_completo` ou `get_dashboard_completo_turno`) e filtros nas abas |
| indicadores de agendamento | `dashboards/atendimento/components/AgendamentosDashboard.tsx`, `dashboards/atendimento/components/ProximosDias.tsx`, `lib/indicadores-agendamento.ts`, `lib/agenda-vagas.ts` (ver [agendamentos.md](agendamentos.md)) |
| consumo e financeiro do SIGA | `dashboards/consumo/page.tsx`, `lib/contrato-siga.ts` (tabela de planos e cálculo), `lib/consumo-siga.ts` (consultas), migração `2026-12-18_contratos_siga.sql` (ver [consumo-siga.md](consumo-siga.md)) |
| relatório de agendamentos | `sistema-filas/relatorios/agendamentos/`, `lib/relatorio-agendamentos.ts`, `lib/relatorio-agendamentos-excel.ts` |
| filtros dos relatórios (atendimento, pendências e agendamentos) | `components/relatorios/FiltroMultiplo.tsx`, `lib/opcoes-filtro.ts` (opções conforme os outros filtros) e, nos de atendimento, `sistema-filas/shared/filtros-atendimento.ts` |
| integrações (SOC) | `configuracoes/integracoes/` (lista de Exporta Dados e web services em `catalogo.ts`), funções `get_integracao_soc` e `salvar_integracao_soc` |
| e-mail de faltas | `relatorios/agendamentos/EnviarFaltas.tsx`, `lib/faltas-email.ts`, `lib/faltas-excel.ts`, `api/faltas-email/route.ts`, `docs/n8n/enviar_faltas_email.json` |
| modelos de e-mail, assinatura e SMTP | `configuracoes/emails/`, `lib/modelos-email.ts` (textos padrão e HTML), `lib/ler-modelos-email.ts`, `components/emails/PreviaEmail.tsx`; funções `get_email_configuracao`, `salvar_email_configuracao` e `get_modelos_email` (ver [emails.md](emails.md)) |
| prioridade dos agendados nas filas | `hooks/useAgendamentosFila.ts`, `components/recepcao/HorarioAgendado.tsx`, `compararPrioridadeAgendamento` e `idsComPrioridade` em `lib/agendamentos.ts`; ordenação em `senhas-recepcao/page.tsx` e `filas/[id]/page.tsx`; opção em `configuracoes/unidade` |
| agendamentos do SOC | fluxo n8n `docs/n8n/sincronizar_agendamentos_soc.json`, tabelas `agendamentos`, `agenda_vagas` e `agendamentos_sincronizacoes`, funções `sincronizar_agendamentos` e `sincronizar_vagas_agenda`, `docs/agendamentos.md` |
| totem de autoatendimento | `(full-width-pages)/totem/page.tsx`, `lib/totem.ts`, `api/totem/route.ts`, fluxo n8n `docs/n8n/totem_soc.json`, migração `2026-12-11_totem.sql`; perfil `totem` em `lib/proxy-supabase.ts`, `SignInForm.tsx`, `UserFormDialog.tsx` e `configuracoes/users` (ver [totem.md](totem.md)) |
| relatórios | `sistema-filas/relatorios/*`, `src/app/api/relatorio*` |
| indicadores | `analise-dados/*`, `api/indicadores*` |
| ASO | `aso/*`, `lib/aso-assinatura.ts`, `api/enviar-asos-concluidos` |
| GED | `FuncionarioModal.tsx`, `api/download-documento-ged` |
| chat | `src/components/chat/*` |

## Procedimento seguro

Regra permanente: toda alteração funcional deve atualizar, na mesma entrega, os documentos relacionados em `docs/` e o `README.md` quando a navegação ou a visão geral forem afetadas.

1. identifique rota, perfil, unidade e tabelas afetadas;
2. verifique consumidores com `rg`;
3. preserve contratos de status e payloads externos;
4. faça mudança pequena e tipada;
5. valide `npx tsc --noEmit`, lint direcionado e build;
6. teste com usuário de cada papel afetado;
7. confira n8n e banco quando houver integração;
8. atualize documentação e migração; para rotas, workflows, telas ou tabelas novas, siga [atualizacao-documentacao.md](atualizacao-documentacao.md), que cobre os `.md`, o Swagger e o documento técnico.

## Nova página

Crie `page.tsx`, defina permissão no proxy (`ROUTE_PERMISSIONS`), adicione ao menu com os mesmos papéis, aplique unidade em consultas e documente em `paginas.md`. Uma rota que não esteja em `ROUTE_PERMISSIONS` fica acessível a qualquer usuário logado.

## Nova rota de API

Use `getAuthSession()` no início do handler, use `auth.unidadeId` em vez de dados do corpo, chame o n8n somente pelo servidor, com `chamarN8n` de `src/lib/n8n.ts` (inclui o `x-api-key`), e documente em `api.md` e no Swagger.

## Nova consulta ao SOC

Não escreva código, chave, empresa ou URL no fluxo: inclua o Exporta Dados em `configuracoes/integracoes/catalogo.ts`, envie `unidade_id` ao fluxo, leia `integracao_soc` e `integracao_soc_exporta_dados` pelo identificador e faça uma chamada por vez. Modelo: `docs/n8n/importar_ficha_soc.json`. Documente em [integracoes.md](integracoes.md).

## Novo estado de atendimento

Pesquise estados atuais em `atendimentos`, `atendimento_exames`, recepção, fila dinâmica, painel, relatórios e componentes `StatusSenha*`. Atualize todos em uma única entrega e coordene automações.

Dados recebidos pelo SSE podem conter `status: null` durante registros incompletos ou transições. Consumidores como `senhas-recepcao/page.tsx` devem tratar esse valor como estado desconhecido (`SEM STATUS`) e nunca chamar métodos de string diretamente sem normalização.

## Alteração de banco

Prepare migração reversível, adicione default para coluna obrigatória nova, atualize tipos/consultas e confirme RLS. Como não há migrações versionadas hoje, instituí-las é prioridade técnica.

## Alteração de webhook

Atualize variável, Route Handler, validação, documentação e workflow n8n. Nunca faça o frontend chamar webhook privado diretamente.

## Consultas em massa no Supabase

Evite enviar listas grandes diretamente para `.in(...)`: o PostgREST codifica os valores na URL e proxies podem rejeitar a requisição antes de devolver os cabeçalhos CORS. Divida nomes, CPFs, fichas e IDs em lotes pequenos e nunca converta silenciosamente uma resposta com `error` em uma lista vazia, pois isso pode produzir estados falsos como “Sem atendimento”.

## Débitos técnicos conhecidos

- páginas operacionais muito extensas concentram consulta, regra e UI;
- uso frequente de `any` reduz proteção de tipos;
- o esquema do Supabase está versionado como fotografia (`docs/sql/schema_public.sql`), mas ainda sem migrações;
- 24 funções antigas ou duplicadas continuam no banco (ver [funcoes-banco.md](funcoes-banco.md));
- desenvolvimento compartilha dados de produção;
- permissões aparecem em proxy e menu, exigindo sincronização manual;
- há rota de análise por especialidade implementada, mas oculta no menu;
- há dois conjuntos históricos de componentes UI; evite criar uma terceira variante.

Pendências de segurança levantadas em outubro de 2026 (detalhes na seção 9 do documento técnico):

- **políticas RLS abertas:** sem login é possível ler todos os pacientes (nome, CPF, nascimento) e alterar ou excluir exames; usuários logados alteram pacientes e unidades de qualquer unidade e podem mudar o próprio papel; RLS desativado em `chamadas_bloqueio` e `debug_reabertura_exames` (ver [banco-de-dados.md](banco-de-dados.md#rls));
- funções `SECURITY DEFINER` sem conferência de unidade (`get_dashboard_completo`, `get_dashboard_completo_turno`, `gerar_senha_java`) e `handle_new_user` aceitando o papel enviado no cadastro (ver [funcoes-banco.md](funcoes-banco.md#pontos-de-atenção));
- `gerar_senha_novo` sem trava e com data do servidor, podendo repetir senha com o aplicativo Java;
- `POST /api/gerar-declaracao` não valida sessão;
- distribuidor SSE sem autenticação e com CORS aberto: quem souber o `unidadeId` recebe filas, nomes de pacientes e chat; porta 8765 também exposta direto na VPS; sem reconexão automática ao banco (ver [distribuidor-sse.md](distribuidor-sse.md#pontos-de-atenção));
- senha do usuário SOC e `x-api-key` escritas dentro de nodes do n8n, em vez do cofre de credenciais (situação por fluxo em [integracoes.md](integracoes.md));
- `consultar_relatorio` termina com erro em cerca de 63% das execuções; investigar consultas a jobs inexistentes ou expirados;
- na VPS: firewall não sincronizado, UFW inativo, EasyPanel e portas do Docker Swarm expostas, imagens `latest` e backup apenas semanal.

## Refatorações recomendadas

Priorize extração gradual, com testes de comportamento:

1. hooks de contexto do usuário/unidade;
2. repositórios tipados para tabelas Supabase;
3. constantes únicas de status e papéis;
4. serviços para transições de atendimento;
5. componentes menores nas páginas acima de 800 linhas;
6. testes de contrato para payloads n8n;
7. ambiente de homologação.

## Checklist de entrega

- nenhuma credencial adicionada ao Git;
- consultas isoladas por unidade;
- rota e menu com os mesmos papéis;
- estados tratados em todos os consumidores;
- loading, erro e confirmação preservados;
- TypeScript e build aprovados;
- documentação atualizada.

## Limpeza realizada em setembro de 2026

Foram removidas páginas demonstrativas do template e seus componentes exclusivos: exemplos de gráficos, formulários, tabela, calendário, página vazia e elementos UI. Também foram removidos a tela privada `_aso` e seu endpoint exclusivo `relatorio-aso`. Não foram removidos componentes compartilhados com funcionalidades do produto.

## Auditoria de `(others-pages)` em outubro de 2026

Todas as rotas restantes de `(others-pages)` foram auditadas por referências e convenções do App Router. Os auxiliares de ASO (`components`, `hooks`, `types` e `utils`) possuem consumidores ativos e devem ser preservados. As pastas `(chart)`, `(forms)`, `(tables)`, `blank` e `calendar` estão vazias e não geram rotas nem artefatos no build.

A limpeza removeu imports, variáveis e componentes locais comprovadamente sem uso nas configurações, assinatura de ASO e dashboard de atendimento. Os cabeçalhos ordenáveis que eram recriados durante a renderização passaram a ser funções de renderização, sem alterar filtros, ordenação ou a interface. Nenhum arquivo funcional foi excluído porque não foram encontrados arquivos-fonte órfãos com remoção segura.

## Revisão geral em dezembro de 2026

Revisão sem mudança de comportamento, telas ou regras. Banco, n8n e os débitos técnicos conhecidos ficaram fora.

- **Arquivos órfãos removidos** (nenhum import os alcançava): gráficos antigos de `components/atendimento/dashboards/` (`Grafico*.tsx` e `chartConfig.ts`), `DeclaracaoPresenca.tsx`, `StatusAtendimentoBadge.tsx` e `useStatusAtendimentos.ts` do ASO (desligados desde a otimização das views), componentes do template (`ChartTab`, `form/Label`, `NotificationDropdown`, `tables/Pagination`, `ui/chart`, `ui/dropdown/DropdownItem`, `ui/modal/index`, `ui/sonner`, `ui/table/index`, `UserProfilePage`, `SidebarWidget`), hooks `useGoBack` e `useModal`, `lib/user.ts` e a declaração `jsvectormap.d.ts`.
- **Dependências removidas** do `package.json`: `autoprefixer`, `canvas`, `dom-to-image-more`, `escpos`, `escpos-network`, `file-saver`, `html2canvas`, `html2pdf.js`, `iconv-lite`, `jspdf`, `jspdf-autotable`, `node-thermal-printer`, `puppeteer` (a declaração usa `puppeteer-core` com `@sparticuz/chromium`), `xlsx` (as planilhas usam `xlsx-js-style`), `@tailwindcss/forms`, `@types/date-fns` e `@types/react-transition-group`. Rode `npm install` (ou `npm ci`) para alinhar o `node_modules` local. O SVGR (`@svgr/webpack`, regras em `next.config.ts` e `src/svg.d.ts`) **deve ficar**: `src/icons/index.tsx` importa os `.svg` como componentes React (ícones da sidebar e de outras telas), e sem ele a interface quebra só em execução, não no build.
- **Código morto**: imports, variáveis, estados e exports sem uso; blocos de código e JSX comentados.
- **Segurança das dependências**: `next` e `eslint-config-next` atualizados de 16.2/16.0 para 16.5.0, corrigindo alertas do Next.js (desvio do Proxy no App Router com Turbopack, negação de serviço e SSRF em Server Actions), e `npm audit fix` sem `--force`. Restam alertas altos só na cadeia do `puppeteer-core` (`extract-zip`, `basic-ftp`, `zod` do `chromium-bidi`), usado apenas por `/api/gerar-declaracao`; a correção sugerida rebaixaria o pacote e não foi aplicada.
- **Node local**: algumas ferramentas de desenvolvimento pedem Node 22.13 ou superior (avisos `EBADENGINE` no `npm ci`); não afeta o build.
- **Correção**: o cadastro de usuário (`UserFormDialog`) passou a tratar o erro do `supabase.auth.signUp`, que antes exibia sucesso mesmo quando o cadastro falhava.

## Responsividade mínima

As páginas de `(full-width-pages)` e `(others-pages)` devem funcionar sem rolagem horizontal global em telas estreitas. O padrão adotado é: `min-h-dvh` para telas completas, controles empilhados no mobile, grids iniciando em uma coluna, botões com quebra de linha, diálogos limitados à largura da viewport e tabelas extensas dentro de contêineres com `overflow-x-auto`.

Em dezembro de 2026 todas as telas logadas foram conferidas em 375px (largura de celular), sem rolagem horizontal da página. Ajustes feitos: cabeçalhos do Dashboard, dos relatórios (Geral e Pendências de Exames) e da Gestão de ASO empilham título e controles abaixo de `md`/`lg` e os botões quebram linha; listas de abas (`TabsList`) com três ou mais abas usam `group-data-horizontal/tabs:h-auto max-w-full flex-wrap`, porque o componente fixa a altura em `h-8` e um simples `h-auto` não sobrescreve. Tabelas largas (por empresa, por tipo, produtividade) e o Kanban rolam de lado dentro do próprio card, o que é esperado. Para conferir uma tela nova: no navegador, emular 375×812 e verificar que `document.documentElement.scrollWidth` é igual à largura da janela.

O painel de senhas preserva o layout horizontal em telas grandes e muda para destaque + histórico empilhados abaixo de `lg`. Tipografia crítica usa `clamp()` para continuar legível sem extrapolar a viewport. Essas adaptações são exclusivamente visuais: regras de fila, áudio, permissões, consultas, transições de estado e payloads não devem variar por breakpoint.
