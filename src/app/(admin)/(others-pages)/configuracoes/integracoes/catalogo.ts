/**
 * O que cada módulo do sistema usa do SOC: Exporta Dados, web services e campos
 * da configuração. Consulta nova ao SOC entra aqui (e em docs/integracoes.md);
 * a tela e o quadro "Situação por módulo" saem desta lista.
 */

import { emailValido } from "@/lib/faltas-email"

export type Modulo = "recepcao" | "agendamentos" | "totem" | "aso" | "faltas"

export interface ModuloSoc {
    id: Modulo
    nome: string
    descricao: string
}

export const MODULOS: ModuloSoc[] = [
    { id: "recepcao", nome: "Recepção", descricao: "Importar ficha pelo sequencial, na Chamada de Senhas." },
    { id: "agendamentos", nome: "Agendamentos", descricao: "Sincronização da agenda, horários livres e ocupação." },
    { id: "totem", nome: "Totem", descricao: "Autoatendimento: cadastro, riscos e criação da ficha." },
    { id: "aso", nome: "Gestão de ASO", descricao: "ASOs, documentos do GED e envio por e-mail." },
    { id: "faltas", nome: "E-mail de faltas", descricao: "Relatório de faltas enviado às empresas, em Relatórios > Agendamentos." },
]

export interface ExportaDadosPadrao {
    identificador: string
    nome: string
    uso: string
    /** O primeiro define o grupo em que aparece na tela. */
    modulos: [Modulo, ...Modulo[]]
}

/** Exporta Dados usados pelo sistema (identificador fixo, lido pelos fluxos do n8n). */
export const EXPORTA_DADOS_PADRAO: ExportaDadosPadrao[] = [
    { identificador: "exames_ficha", nome: "Exames da Ficha (por sequencial)", uso: "Empresa, funcionário e exames do sequencial digitado.", modulos: ["recepcao", "totem"] },
    { identificador: "aso_ficha", nome: "ASO da Ficha (por sequencial)", uso: "Dados do funcionário, riscos e exames do ASO.", modulos: ["recepcao", "totem"] },
    { identificador: "aso_exames", nome: "ASO com Exames", uso: "Tipo do ASO e nome dos exames; na Gestão de ASO, os exames de cada funcionário.", modulos: ["recepcao", "totem", "aso"] },
    { identificador: "empresa_por_codigo", nome: "Cadastro de Empresas (por código)", uso: "CNPJ e razão social da empresa da ficha.", modulos: ["recepcao", "totem"] },

    { identificador: "agendados_agenda", nome: "Listagem de funcionários com atendimento em uma agenda", uso: "Lista de agendados do dia.", modulos: ["agendamentos"] },
    { identificador: "agendamentos_funcionario", nome: "Agendamentos Futuros do Funcionário", uso: "Horário e código de cada agendamento.", modulos: ["agendamentos"] },
    { identificador: "pedido_exame", nome: "Pedido de Exame", uso: "Sequencial da ficha e busca por CPF.", modulos: ["agendamentos", "totem", "aso"] },
    { identificador: "horarios_livres", nome: "Horários Livres da Agenda", uso: "Vagas livres por dia: capacidade e ocupação da agenda.", modulos: ["agendamentos"] },

    { identificador: "cadastro_funcionario_cpf", nome: "Cadastro de funcionário por CPF (Busca avançada)", uso: "Confirma no SOC quem chega sem agendamento.", modulos: ["totem"] },
    { identificador: "exames_funcionario", nome: "Exames do Funcionário", uso: "Exames da ficha criada no SOC, pelo tipo de exame (exceto periódico).", modulos: ["totem"] },
    { identificador: "convocacao_exames", nome: "Convocação de Exames", uso: "Exames pendentes até o fim do mês da antecedência.", modulos: ["totem"] },
    { identificador: "riscos_funcionario", nome: "Riscos do Funcionário", uso: "Riscos do funcionário para saber se exige o formulário psicossocial.", modulos: ["totem"] },

    { identificador: "empresas_ativas", nome: "Cadastro de Empresas (todas)", uso: "Empresas consultadas na busca automática de ASOs.", modulos: ["aso"] },
    { identificador: "documentos_ged", nome: "Documentos do GED (SOCGED)", uso: "ASOs e documentos de cada empresa, e o ASO anexado ao e-mail.", modulos: ["aso"] },
    { identificador: "emails_empresa", nome: "E-mails da Empresa", uso: "Destinatários do ASO, da pendência e do relatório de faltas, conforme o perfil de contato.", modulos: ["aso", "faltas"] },
]

export const PADRAO_POR_IDENTIFICADOR = new Map(EXPORTA_DADOS_PADRAO.map((e) => [e.identificador, e]))

export interface WebServicePadrao {
    identificador: string
    nome: string
    descricao: string
    placeholder: string
    modulo: Modulo
}

/** Outros web services do SOC: só a URL do WSDL (gravada em integracao_soc.ws_urls). */
export const OUTROS_WEBSERVICES: WebServicePadrao[] = [
    {
        identificador: "socged",
        nome: "SOCGED",
        descricao: "Gestão de ASO: consulta, envio e alteração de documentos no GED.",
        placeholder: "endereço do WSDL do SOCGED",
        modulo: "aso",
    },
    {
        identificador: "download_arquivos",
        nome: "Download de Arquivos",
        descricao: "Gestão de ASO: download dos arquivos do GED.",
        placeholder: "endereço do WSDL do Download de Arquivos",
        modulo: "aso",
    },
    {
        identificador: "resultado_exames",
        nome: "Resultado de Exames",
        descricao: "Totem: cria a ficha (incluirPedidoExame) do agendado sem ficha do dia.",
        placeholder: "endereço do WSDL do Resultado de Exames",
        modulo: "totem",
    },
    {
        identificador: "aso",
        nome: "ASO",
        descricao: "Totem: marca \"Imprime os exames não pertencentes a esta ficha?\" no ASO da ficha criada (incluiDadosAso).",
        placeholder: "endereço do WSDL do ASO",
        modulo: "totem",
    },
]

export interface ParametroPadrao {
    /** Chave em integracao_soc.parametros, lida pelos fluxos do n8n. */
    chave: string
    nome: string
    dica: string
    placeholder: string
    tipo: "codigo" | "email"
    modulo: Modulo
    obrigatorio: boolean
}

/** Códigos do SOC e e-mails corporativos de cada módulo (gravados em integracao_soc.parametros). */
export const PARAMETROS: ParametroPadrao[] = [
    { chave: "ged_tipo_busca", nome: "SOCGED: ASOs pendentes", dica: "Pasta dos ASOs pendentes, lida na busca automática.", placeholder: "ex.: 13", tipo: "codigo", modulo: "aso", obrigatorio: true },
    { chave: "ged_tipo_consulta", nome: "SOCGED: resultado de exames", dica: "Pasta dos resultados, comparada com os exames de cada funcionário.", placeholder: "ex.: 14", tipo: "codigo", modulo: "aso", obrigatorio: true },
    { chave: "ged_tipo_assinado", nome: "SOCGED: ASOs assinados e/ou enviados", dica: "Pasta para onde o ASO vai ao ser assinado e de onde sai o anexo do e-mail.", placeholder: "ex.: 17", tipo: "codigo", modulo: "aso", obrigatorio: true },
    { chave: "aso_email_perfil", nome: "Perfil de contato", dica: "Código do perfil, no SOC, dos contatos que recebem o ASO.", placeholder: "código do perfil", tipo: "codigo", modulo: "aso", obrigatorio: true },
    { chave: "aso_email_remetente", nome: "E-mail remetente", dica: "Conta corporativa que envia o ASO e a pendência.", placeholder: "aso@empresa.com.br", tipo: "email", modulo: "aso", obrigatorio: true },
    { chave: "aso_email_contato", nome: "E-mail para contato", dica: "Informado no texto do e-mail, para dúvidas.", placeholder: "contato@empresa.com.br", tipo: "email", modulo: "aso", obrigatorio: false },
    { chave: "aso_email_copia", nome: "Cópia oculta", dica: "Recebe cópia de todos os envios. Separe com vírgula.", placeholder: "conta@gmail.com", tipo: "email", modulo: "aso", obrigatorio: false },

    { chave: "faltas_email_perfil", nome: "Perfil de contato", dica: "Código do perfil de faturamento dos contatos no SOC.", placeholder: "código do perfil", tipo: "codigo", modulo: "faltas", obrigatorio: true },
    { chave: "faltas_email_remetente", nome: "E-mail remetente", dica: "Conta corporativa que envia o relatório de faltas.", placeholder: "faturamento@empresa.com.br", tipo: "email", modulo: "faltas", obrigatorio: true },
    { chave: "faltas_email_resposta", nome: "Responder para", dica: "Recebe as respostas das empresas. Vazio = remetente.", placeholder: "faturamento@empresa.com.br", tipo: "email", modulo: "faltas", obrigatorio: false },
    { chave: "faltas_email_copia", nome: "Cópia oculta", dica: "Recebe cópia de todos os envios. Separe com vírgula.", placeholder: "conta@gmail.com", tipo: "email", modulo: "faltas", obrigatorio: false },
]

/** Mensagem do primeiro parâmetro preenchido com valor inválido; null = tudo certo. */
export function erroNosParametros(valores: Record<string, string>): string | null {
    for (const p of PARAMETROS) {
        const valor = valores[p.chave]?.trim()
        if (!valor) continue
        const nomeModulo = MODULOS.find((m) => m.id === p.modulo)?.nome
        if (p.tipo === "codigo" && !/^\d+$/.test(valor)) return `${nomeModulo}: "${p.nome}" deve ter só números.`
        // Só a cópia aceita mais de um endereço.
        const enderecos = p.chave.endsWith("_copia") ? valor.split(",").map((e) => e.trim()) : [valor]
        if (p.tipo === "email" && !enderecos.every(emailValido)) return `${nomeModulo}: e-mail inválido em "${p.nome}".`
    }
    return null
}

/** Campos da configuração que um módulo pode exigir. */
export type CampoConfig = "empresaPrincipal" | "codigoResponsavel" | "codigoUsuario" | "wsUsername" | "wsSenha" | "wsUrl" | "codigoAgenda"

const ROTULO_CAMPO: Record<CampoConfig, string> = {
    empresaPrincipal: "Empresa principal",
    codigoResponsavel: "Código do responsável",
    codigoUsuario: "Código do usuário",
    wsUsername: "Username",
    wsSenha: "Chave de acesso",
    wsUrl: "URL do web service Exporta Dados",
    codigoAgenda: "Código do usuário Agenda",
}

const CAMPOS_COMUNS: CampoConfig[] = ["empresaPrincipal", "wsUsername", "wsSenha", "wsUrl"]
const CAMPOS_DO_MODULO: Record<Modulo, CampoConfig[]> = {
    recepcao: [],
    agendamentos: ["codigoAgenda"],
    totem: ["codigoResponsavel", "codigoUsuario"],
    aso: ["codigoResponsavel", "codigoUsuario"],
    faltas: [],
}

export interface Preenchimento {
    campos: Record<CampoConfig, boolean>
    /** Identificadores com código, chave e ativos. */
    exportaDados: Set<string>
    webServices: Set<string>
    parametros: Set<string>
}

/** Nomes do que falta preencher para o módulo funcionar. */
export function pendenciasDoModulo(modulo: Modulo, p: Preenchimento): string[] {
    return [
        ...[...CAMPOS_COMUNS, ...CAMPOS_DO_MODULO[modulo]].filter((c) => !p.campos[c]).map((c) => ROTULO_CAMPO[c]),
        ...OUTROS_WEBSERVICES.filter((w) => w.modulo === modulo && !p.webServices.has(w.identificador)).map((w) => `URL ${w.nome}`),
        ...EXPORTA_DADOS_PADRAO.filter((e) => e.modulos.includes(modulo) && !p.exportaDados.has(e.identificador)).map((e) => e.nome),
        ...PARAMETROS.filter((x) => x.obrigatorio && x.modulo === modulo && !p.parametros.has(x.chave)).map((x) => x.nome),
    ]
}
