# E-mails às empresas

**Configurações > E-mails** (só admin), uma configuração por unidade, em `email_configuracao`:

- **Modelos:** assunto e texto do relatório de faltas, do envio de ASO e da pendência de exame, com prévia. **Voltar ao texto padrão** descarta a personalização.
- **Assinatura:** texto e imagem, no fim de todos os e-mails. Sem ela, os de ASO saem com "Departamento de ASO" e o de faltas, sem assinatura.
- **Servidor de envio (SMTP):** só cadastro, para o envio pelo back-end no futuro. Hoje todos os e-mails saem pela credencial SMTP do n8n.

| E-mail | Modelo e assinatura | Conta SMTP | Remetente e cópia oculta |
|---|---|---|---|
| Relatório de faltas | tela | credencial do n8n | Integrações |
| Envio de ASO e pendência | tela, depois de ajustar o fluxo (abaixo) | credencial do n8n | fixos no fluxo |

## Modelos

Os textos padrão e as variáveis estão em `MODELOS_EMAIL` (`src/lib/modelos-email.ts`). O banco guarda só os modelos personalizados; os demais acompanham o padrão do sistema. Modelo novo: incluir em `MODELOS_EMAIL` e usar na rota que envia; não exige migração.

O texto é simples: linha em branco separa parágrafos, `**texto**` fica em negrito, sites e e-mails viram links. O que for digitado nunca vira HTML. A prévia usa a mesma função do envio (`emailEmHtml`), num iframe que não executa scripts.

`{contato}`, nos modelos de ASO, é o "E-mail para contato" de Integrações. Sem ele, o modelo que o cita não é usado, e o e-mail sai com o texto do fluxo.

Em **Enviar faltas por e-mail**, o texto começa pelo modelo salvo e pode ser mudado só para aquele envio.

## Assinatura

A imagem (PNG, JPG ou GIF, até 1 MB) vai para o bucket `logos`, com nome novo a cada troca: os e-mails já enviados apontam para a antiga, que não é apagada. É carregada pela internet, e alguns programas de e-mail só a mostram depois que o destinatário permite imagens.

## SMTP

Nenhum fluxo do n8n nem rota do sistema lê este cadastro. Ele existe para quando o envio sair do n8n e passar para o back-end.

Campos em `email_configuracao`: `smtp_host`, `smtp_porta`, `smtp_seguranca` (`ssl` ou `starttls`), `smtp_usuario` e `smtp_senha`. O back-end deve ler com `service_role`, pela `unidade_id`; as funções não devolvem a senha.

A senha nunca volta para o navegador; a tela só mostra que está salva. Trocar o servidor ou o usuário exige digitar a senha de novo, e remover o servidor apaga a senha. No banco ela fica em texto, como a senha do SOC, numa tabela sem acesso direto dos usuários.

## Para ativar

1. Rodar a migração `2026-12-17_modelos_email.sql`.
2. Publicar o sistema e preencher Configurações > E-mails. O fluxo `enviar_faltas_email` não muda.
3. Para o ASO, ajustar os três nodes de e-mail: [n8n/altera_socged_asos_modelos.md](n8n/altera_socged_asos_modelos.md). Antes disso, os modelos e a assinatura não têm efeito nos e-mails de ASO.

Sem a migração, o sistema continua enviando com os textos padrão; só a tela de e-mails não abre.
