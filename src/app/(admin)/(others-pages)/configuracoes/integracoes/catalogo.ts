/**
 * O que cada módulo do sistema usa do SOC: Exporta Dados, web services e campos
 * da configuração. Consulta nova ao SOC entra aqui (e em docs/integracoes.md);
 * a tela e o quadro "Situação por módulo" saem desta lista.
 */

export type Modulo = "recepcao" | "agendamentos" | "totem" | "aso"

export interface ModuloSoc {
    id: Modulo
    nome: string
    descricao: string
    /** Fluxo do n8n que ainda usa valores fixos e não lê esta tela. Apagar quando o fluxo for trocado. */
    aviso?: string
}

export const MODULOS: ModuloSoc[] = [
    { id: "recepcao", nome: "Recepção", descricao: "Importar ficha pelo sequencial, na Chamada de Senhas." },
    { id: "agendamentos", nome: "Agendamentos", descricao: "Sincronização da agenda, horários livres e ocupação." },
    { id: "totem", nome: "Totem", descricao: "Autoatendimento: cadastro, riscos e criação da ficha." },
    { id: "aso", nome: "Gestão de ASO", descricao: "ASOs, documentos do GED e envio por e-mail.", aviso: "Os fluxos deste módulo ainda usam valores fixos: preencher aqui não muda o funcionamento atual." },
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
    { identificador: "emails_empresa", nome: "E-mails da Empresa", uso: "Destinatários do envio do ASO e da pendência.", modulos: ["aso"] },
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
}

export interface Preenchimento {
    campos: Record<CampoConfig, boolean>
    /** Identificadores com código, chave e ativos. */
    exportaDados: Set<string>
    webServices: Set<string>
}

/** Nomes do que falta preencher para o módulo funcionar. */
export function pendenciasDoModulo(modulo: Modulo, p: Preenchimento): string[] {
    return [
        ...[...CAMPOS_COMUNS, ...CAMPOS_DO_MODULO[modulo]].filter((c) => !p.campos[c]).map((c) => ROTULO_CAMPO[c]),
        ...OUTROS_WEBSERVICES.filter((w) => w.modulo === modulo && !p.webServices.has(w.identificador)).map((w) => `URL ${w.nome}`),
        ...EXPORTA_DADOS_PADRAO.filter((e) => e.modulos.includes(modulo) && !p.exportaDados.has(e.identificador)).map((e) => e.nome),
    ]
}
