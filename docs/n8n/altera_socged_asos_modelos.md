# Modelos de e-mail no `altera_socged_asos`

O fluxo do ASO não é versionado aqui. Para ele usar os textos e a assinatura de **Configurações > E-mails**, mudam só o assunto e o corpo dos três nodes de e-mail. Destinatários, anexos, remetente, cópia oculta, conta SMTP e o resto do fluxo ficam como estão.

O sistema envia em `body.emails` os textos da unidade que personalizou o modelo ou salvou a assinatura. Sem `emails` (nada configurado, ou versão antiga do sistema), vale o texto que já está no node.

Antes: duplicar o fluxo, ou anotar a versão atual no histórico do n8n, para poder voltar.

## `Envia e-mail com ASO - Enviar ASO` e `Envia e-mail com ASO - Liberar e enviar`

Nos dois nodes, igual.

**Subject** (modo Expression), trocar tudo por:

```
{{ $('Webhook1').first().json.body.emails?.aso_envio?.assunto.replace(/\{documento\}/g, () => $json.nomeGed ?? '').replace(/\{funcionario\}/g, () => $json.nomePaciente ?? '') ?? 'ASO - ' + $json.nomeGed }}
```

**HTML**: mudar para o modo Expression e manter o conteúdo atual entre o começo e o fim abaixo.

No começo, antes de `<html>`:

```
{{ $('Webhook1').first().json.body.emails?.aso_envio?.html.replace(/\{documento\}/g, () => $json.nomeGed ?? '').replace(/\{funcionario\}/g, () => $json.nomePaciente ?? '') ?? `
```

No fim, depois de `</html>`:

```
` }}
```

## `Envia e-mail de pendência - Enviar pendência`

**Subject** (modo Expression), trocar tudo por:

```
{{ $('Webhook1').first().json.body.emails?.aso_pendencia?.assunto.replace(/\{funcionario\}/g, () => $json.nomePaciente ?? '').replace(/\{justificativa\}/g, () => $json.justificativa ?? '') ?? 'Pendência de Exame - ' + $json.nomePaciente }}
```

**Email Format**: mudar de Text para HTML.

**HTML** (modo Expression), com o e-mail de contato atual no lugar de `CONTATO`:

```
{{ (() => { const e = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\n/g, '<br>'); const nome = e($json.nomePaciente); const motivo = e($json.justificativa); const html = $('Webhook1').first().json.body.emails?.aso_pendencia?.html; return html ? html.replace(/\{funcionario\}/g, () => nome).replace(/\{justificativa\}/g, () => motivo) : `Prezado(a) cliente,<br><br>O funcionário(a) ${nome} possui pendência na realização de exames, pelo seguinte motivo:<br><br>${motivo}<br><br>Em caso de dúvidas, favor contatar: CONTATO<br><br>Esta é uma mensagem automática. Por favor, não responda a este e-mail.<br><br>Atenciosamente,<br>Departamento de ASO<br>Doctor’s Saúde e Segurança no Trabalho`; })() }}
```

## Conferir

1. Antes de publicar, abrir cada expressão e ver o resultado com os dados de uma execução anterior: deve aparecer o texto atual, porque ela não tem `emails`.
2. Depois de publicar, enviar um ASO de teste para um contato próprio, com e sem modelo personalizado.
