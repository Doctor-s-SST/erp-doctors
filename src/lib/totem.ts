/**
 * Autoatendimento do totem: o funcionário digita o CPF e o atendimento é criado
 * sem passar pela recepção, sempre com o nome (o painel chama pelo nome).
 *
 * - Agendado hoje com a ficha do dia no SOC: ficha importada e encaminhada às
 *   especialidades (gerar_senha_novo -> registrar_dados_ficha_novo ->
 *   finalizar_recepcao_novo).
 * - Agendado sem a ficha do dia: cria a ficha no SOC (incluirPedidoExame, pelo
 *   n8n, com o tipo de exame do agendamento) e segue como acima.
 * - Fora da agenda (encaixe) ou ficha com particularidade: registra os dados que
 *   houver (agenda, ficha ou cadastro do SOC por CPF) e o atendimento aguarda a
 *   recepção, que chama pelo nome.
 * - Sem dados (CPF não encontrado no SOC, falha): orienta ir ao balcão.
 *
 * Só roda no servidor (rota /api/totem), com a sessão do usuário do totem.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

const FUSO = "America/Sao_Paulo"
const GUICHE_TOTEM = "TOTEM"
const ATENDENTE_TOTEM = "Totem"
const OBSERVACAO_TOTEM = "Autoatendimento (totem)"

/** Por que não foi direto às salas (só para log e API; a tela não mostra). */
export type MotivoRecepcao =
    | "fora_da_agenda"
    | "agenda_duplicada"
    | "sem_ficha"
    | "ficha_de_outro_dia"
    | "ficha_divergente"
    | "sem_exames"
    | "tipo_exame_desconhecido"
    | "falha_pedido_exame"
    | "nao_encontrado_soc"
    | "falha_soc"
    | "falha_sistema"

/** Motivo legível, gravado na observação do atendimento para a recepção. */
const TEXTO_MOTIVO: Record<MotivoRecepcao, string> = {
    fora_da_agenda: "fora da agenda",
    agenda_duplicada: "mais de um agendamento hoje",
    sem_ficha: "sem ficha no SOC",
    ficha_de_outro_dia: "ficha de outro dia",
    ficha_divergente: "ficha de outro CPF",
    sem_exames: "exames da ficha sem sala cadastrada",
    tipo_exame_desconhecido: "tipo de exame sem ficha automática",
    falha_pedido_exame: "falha ao criar a ficha no SOC",
    nao_encontrado_soc: "não encontrado no SOC",
    falha_soc: "falha ao importar a ficha do SOC",
    falha_sistema: "falha no sistema",
}

/**
 * Aviso do atendimento criado pelo totem para a recepção (atendimentos.alertas_totem,
 * ícone na Chamada de Senhas). A tela do totem não mostra.
 */
export type AlertaTotem = {
    tipo: "demissional" | "sem_medico" | "exames_fora_kanban" | "data_resultado" | "aso" | "formulario"
    texto: string
}

export type RespostaConsulta =
    | { situacao: "cpf_invalido" }
    | { situacao: "ja_registrado"; primeiroNome: string | null }
    | { situacao: "agendado"; primeiroNome: string | null }
    | { situacao: "encaixe"; primeiroNome: null }

export type RespostaConfirmacao =
    | { situacao: "cpf_invalido" }
    | { situacao: "ja_registrado"; primeiroNome: string | null }
    /** Encaminhado às salas. */
    | { situacao: "encaminhado"; primeiroNome: string | null; salas: string[] }
    /** Atendimento criado com o nome; aguarda a recepção. */
    | { situacao: "aguardar_recepcao"; primeiroNome: string | null; motivo: MotivoRecepcao }
    /** Nada foi criado; ir ao balcão. */
    | { situacao: "balcao"; primeiroNome: string | null; motivo: MotivoRecepcao }

type LinhaAgenda = {
    id: string
    nome: string | null
    cpf: string | null
    codigo_empresa: string | null
    nome_empresa: string | null
    codigo_funcionario: string | null
    tipo_compromisso: number | string | null
    sequencial_ficha: string | null
    atendimento_id: string | null
}

type Especialidade = { id: string; nome: string; exames: { nome: string }[] | null }

export type FichaSoc = { dados_gerais?: Record<string, unknown>; exames?: Record<string, unknown>[] }

/** Funcionário do cadastro do SOC por CPF (Exporta Dados, via n8n). */
export type FuncionarioSoc = {
    codigo_empresa: string | null
    nome_empresa: string | null
    codigo: string | null
    nome: string | null
    cpf: string | null
    situacao: string | null
    setor: string | null
    cargo: string | null
    data_nascimento: string | null
}

/** Risco aplicado ao funcionário (Exporta Dados Riscos do Funcionário, via n8n). */
export type RiscoSoc = {
    codigo: string | null
    nome: string | null
    origem: string | null
    aplica_aso: boolean
    aplica_pcmso: boolean
    codigo_esocial: string | null
}

/** Chamadas ao SOC/n8n, injetadas pela rota. */
export type ServicosSoc = {
    importarFicha: (sequencial: string) => Promise<FichaSoc>
    /**
     * Fichas de hoje do funcionário no SOC, com os exames (Exporta Dados Pedido
     * de Exame), a mais recente por último; null = não configurado.
     */
    fichasDoDia: ((p: { codigoEmpresa: string; codigoFuncionario: string }) => Promise<FichaDoDia[]>) | null
    /** null = integração do totem não configurada. */
    cadastroPorCpf: ((cpf: string) => Promise<FuncionarioSoc[]>) | null
    /**
     * Cria a ficha (pedido de exame) e devolve o sequencial e os nomes dos exames
     * enviados; null = não configurado.
     */
    incluirPedidoExame: ((p: { codigoEmpresa: string; codigoFuncionario: string; tipoExame: number }) => Promise<PedidoCriado>) | null
    /** Riscos do funcionário no SOC; null = não configurado. */
    riscos: ((p: { codigoEmpresa: string; codigoFuncionario: string }) => Promise<RiscoSoc[]>) | null
}

/** Ficha de hoje no SOC (fluxo totem_soc, acao fichas_do_dia). */
export type FichaDoDia = { sequencial: string; exames: string[] }

/** Resultado do incluirPedidoExame (fluxo totem_soc). */
export type PedidoCriado = {
    sequencial: string
    exames: string[]
    /** Ficha criada sem médico (código do médico vazio em Integrações). */
    semMedico: boolean
    /** Exames em que a data de resultado não foi gravada no SOC. */
    falhasResultado: { exame: string; erro: string }[]
    /** Falha ao gravar o ASO da ficha (incluiDadosAso). */
    falhaAso: string | null
    /** ASO gravado sem o parecer APTO: o SOC não aceita com exame sem data de resultado. */
    asoSemParecer: boolean
    /** Ficha achada no SOC sem a confirmação do fluxo: ASO e datas não conferidos. */
    semConfirmacao: boolean
}

type DadosFicha = {
    sequencial: string | null
    nome: string
    cpf: string
    nascimento: string | null
    rg: string
    cargo: string
    setor: string
    razaoSocial: string
    cnpj: string
    codigoEmpresa: string
    codigoFuncionario: string
    tipoExame: string
    exames: { exame: string; data: unknown }[]
    especialidades: Especialidade[]
    encaixe: boolean
    alertas: AlertaTotem[]
}

// ---------------------------------------------------------------- utilitários

/** CPF só com dígitos e dígitos verificadores válidos; senão null. */
export function normalizarCpf(valor: unknown): string | null {
    const cpf = String(valor ?? "").replace(/\D/g, "")
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return null
    const digito = (base: string, peso: number) => {
        let soma = 0
        for (const c of base) soma += Number(c) * peso--
        const resto = (soma * 10) % 11
        return resto === 10 ? 0 : resto
    }
    if (digito(cpf.slice(0, 9), 10) !== Number(cpf[9])) return null
    if (digito(cpf.slice(0, 10), 11) !== Number(cpf[10])) return null
    return cpf
}

function formatarCpf(cpf: string): string {
    return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`
}

function hojeIso(agora = new Date()): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(agora)
}

/** "dd/mm/aaaa", "aaaa-mm-dd" ou "aaaa-mm-ddThh..." -> "aaaa-mm-dd"; senão null. */
function dataIso(valor: unknown): string | null {
    const s = String(valor ?? "").trim()
    const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
    if (br) return `${br[3]}-${br[2]}-${br[1]}`
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
    return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : null
}

function normalizarTexto(texto: unknown): string {
    return String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\./g, "").trim().toUpperCase()
}

function texto(valor: unknown): string {
    return String(valor ?? "").trim()
}

function primeiroNome(nome: unknown): string | null {
    const p = texto(nome).split(/\s+/)[0]
    return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : null
}

function nomeProprio(nome: unknown): string {
    return texto(nome).toLowerCase().replace(/(^|\s)\S/g, (l) => l.toUpperCase())
}

/**
 * Tipo de exame do Pedido de Exames (incluirPedidoExame) a partir do
 * TIPOCOMPROMISSO da agenda. Os códigos são os mesmos (a documentação do Exporta
 * Dados da agenda traz 1 e 2 trocados; na prática 1 é Admissional e 2 é
 * Periódico). null = sem equivalente (vai para a recepção).
 */
const TIPO_EXAME_POR_COMPROMISSO: Record<number, number> = {
    1: 1, // Admissional
    2: 2, // Periódico
    3: 3, // Retorno ao Trabalho
    4: 4, // Mudança de Função
    5: 5, // Demissional
    10: 10, // Consulta
    12: 12, // Acidente
    13: 13, // Licença Médica
    14: 14, // Enfermagem
    20: 20, // Terceiros
}

export function tipoExameSoc(tipoCompromisso: unknown): number | null {
    const n = Number(tipoCompromisso)
    if (!Number.isInteger(n) || n <= 0) return null
    if (n >= 900 && n <= 999) return n // ficha personalizada: mesmo código
    return TIPO_EXAME_POR_COMPROMISSO[n] ?? null
}

/** Rótulo do tipo de compromisso para a ficha básica. */
const ROTULO_COMPROMISSO: Record<number, string> = {
    1: "Admissional", 2: "Periódico", 3: "Retorno ao Trabalho", 4: "Mudança de Função", 5: "Demissional",
    10: "Consulta", 12: "Acidente", 13: "Licença Médica", 14: "Enfermagem", 20: "Terceiros",
}

// ---------------------------------------------------------------- riscos

function semAcento(valor: unknown): string {
    return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim()
}

/**
 * Riscos que exigem o formulário psicossocial: cada item da configuração
 * (Unidade > Totem) é o código do risco, o código eSocial ou parte do nome, sem
 * acento e sem diferenciar maiúsculas. Usado no servidor e na tela de configuração.
 */
export function riscosQueExigemFormulario(riscos: RiscoSoc[], configurados: string[]): RiscoSoc[] {
    const itens = configurados.map(semAcento).filter(Boolean)
    if (itens.length === 0) return []
    return riscos.filter((r) => itens.some((item) =>
        semAcento(r.codigo) === item || semAcento(r.codigo_esocial) === item || (!/^[\d.]+$/.test(item) && semAcento(r.nome).includes(item))
    ))
}

/** Riscos configurados na unidade (vazio antes da migração ou sem configuração). */
async function riscosConfigurados(supabase: SupabaseClient, unidadeId: string): Promise<string[]> {
    // select("*"): funciona antes da migração da coluna.
    const { data } = await supabase.from("unidades").select("*").eq("id", unidadeId).maybeSingle()
    const lista = (data as { totem_riscos_formulario?: unknown } | null)?.totem_riscos_formulario
    return Array.isArray(lista) ? lista.map(String).filter((t) => t.trim()) : []
}

/**
 * Consulta os riscos do funcionário e, se algum exigir o formulário psicossocial,
 * acrescenta o alerta "formulario" à ficha. Sem configuração, não consulta.
 */
async function comAlertaFormulario(supabase: SupabaseClient, unidadeId: string, ficha: DadosFicha, soc: ServicosSoc): Promise<DadosFicha> {
    if (!soc.riscos || !ficha.codigoEmpresa || !ficha.codigoFuncionario) return ficha
    try {
        const configurados = await riscosConfigurados(supabase, unidadeId)
        if (configurados.length === 0) return ficha
        const exigem = riscosQueExigemFormulario(await soc.riscos({ codigoEmpresa: ficha.codigoEmpresa, codigoFuncionario: ficha.codigoFuncionario }), configurados)
        if (exigem.length === 0) return ficha
        const nomes = Array.from(new Set(exigem.map((r) => texto(r.nome) || texto(r.codigo))))
        return { ...ficha, alertas: [...ficha.alertas, { tipo: "formulario", texto: `Formulário psicossocial: ${nomes.join(", ")}` }] }
    } catch (error) {
        console.error("Totem: erro ao consultar os riscos:", error)
        return { ...ficha, alertas: [...ficha.alertas, { tipo: "formulario", texto: "Verificar formulário psicossocial: riscos do SOC não consultados" }] }
    }
}

export type FuncionarioComRiscos = {
    codigoEmpresa: string
    nomeEmpresa: string
    codigo: string
    nome: string
    situacao: string
    riscos: RiscoSoc[]
    erro: string | null
}

/**
 * Tela de configuração: riscos de cada cadastro do CPF no SOC (a tela marca os
 * que exigem o formulário com a lista que está sendo editada).
 */
export async function consultarRiscosPorCpf(
    cpfInformado: unknown,
    soc: ServicosSoc
): Promise<{ situacao: "cpf_invalido" | "nao_configurado" } | { situacao: "ok"; funcionarios: FuncionarioComRiscos[] }> {
    const cpf = normalizarCpf(cpfInformado)
    if (!cpf) return { situacao: "cpf_invalido" }
    if (!soc.cadastroPorCpf || !soc.riscos) return { situacao: "nao_configurado" }
    const funcionarios: FuncionarioComRiscos[] = []
    // Um por vez: o SOC não aceita chamadas em paralelo.
    for (const f of await soc.cadastroPorCpf(cpf)) {
        const base = { codigoEmpresa: texto(f.codigo_empresa), nomeEmpresa: texto(f.nome_empresa), codigo: texto(f.codigo), nome: nomeProprio(f.nome), situacao: texto(f.situacao) }
        try {
            funcionarios.push({ ...base, riscos: await soc.riscos({ codigoEmpresa: base.codigoEmpresa, codigoFuncionario: base.codigo }), erro: null })
        } catch (error) {
            funcionarios.push({ ...base, riscos: [], erro: error instanceof Error ? error.message : "Falha ao consultar os riscos" })
        }
    }
    return { situacao: "ok", funcionarios }
}

// ---------------------------------------------------------------- consulta

async function buscarAgenda(supabase: SupabaseClient, unidadeId: string, cpf: string): Promise<LinhaAgenda[]> {
    const { data, error } = await supabase
        .from("agendamentos")
        .select("id, nome, cpf, codigo_empresa, nome_empresa, codigo_funcionario, tipo_compromisso, sequencial_ficha, atendimento_id")
        .eq("unidade_id", unidadeId)
        .eq("data", hojeIso())
        .is("removido_soc_em", null)
        .in("cpf", [cpf, formatarCpf(cpf)])

    if (error) throw error
    return (data || []) as LinhaAgenda[]
}

/** Primeira etapa: o que acontecerá com este CPF (nada é gravado). */
export async function consultarTotem(supabase: SupabaseClient, unidadeId: string, cpfInformado: unknown): Promise<RespostaConsulta> {
    const cpf = normalizarCpf(cpfInformado)
    if (!cpf) return { situacao: "cpf_invalido" }

    const agenda = await buscarAgenda(supabase, unidadeId, cpf)
    if (agenda.length === 0) return { situacao: "encaixe", primeiroNome: null }

    const nome = primeiroNome(agenda[0].nome)
    if (agenda.some((a) => a.atendimento_id)) return { situacao: "ja_registrado", primeiroNome: nome }
    return { situacao: "agendado", primeiroNome: nome }
}

// ---------------------------------------------------------------- gravação

async function gerarSenha(supabase: SupabaseClient, unidadeId: string, preferencial: boolean): Promise<string> {
    const tipo = preferencial ? "PREFERENCIAL" : "NORMAL"
    const { data: senha, error } = await supabase.rpc("gerar_senha_novo", {
        tipo_param: tipo,
        guiche_param: GUICHE_TOTEM,
        atendente_param: ATENDENTE_TOTEM,
        unidade_param: unidadeId,
    })
    if (error || !senha) throw error ?? new Error("Senha não gerada")

    const { data: atendimento, error: erroBusca } = await supabase
        .from("atendimentos")
        .select("id")
        .eq("unidade_id", unidadeId)
        .eq("senha_codigo", senha as string)
        .eq("tipo_senha", tipo)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
    if (erroBusca || !atendimento) throw erroBusca ?? new Error("Atendimento da senha não encontrado")

    return atendimento.id as string
}

/** Avisos da ficha para a recepção, sem repetir o tipo; demissional pelo tipo de exame. */
function alertasDaFicha(ficha: DadosFicha): AlertaTotem[] {
    const alertas = [...ficha.alertas]
    if (normalizarTexto(ficha.tipoExame).includes("DEMISSIONAL")) {
        alertas.unshift({ tipo: "demissional", texto: "Demissional: inativar o funcionário no SOC" })
    }
    return Array.from(new Map(alertas.map((a) => [a.tipo, a])).values())
}

/**
 * Grava os avisos no atendimento (atendimentos.alertas_totem). Falha aqui não
 * impede o atendimento (ex.: migração 2026-12-14_totem_alertas.sql não rodada).
 */
async function gravarAlertas(supabase: SupabaseClient, atendimentoId: string, ficha: DadosFicha): Promise<void> {
    const alertas = alertasDaFicha(ficha)
    if (alertas.length === 0) return
    const { error } = await supabase.from("atendimentos").update({ alertas_totem: alertas }).eq("id", atendimentoId)
    if (error) console.error("Totem: erro ao gravar os alertas do atendimento:", error)
}

/**
 * Cria o atendimento com a ficha. Com `encaminhar`, conclui a recepção (vai às
 * salas); sem, fica aguardando a recepção, já com o nome.
 */
async function registrarAtendimento(
    supabase: SupabaseClient,
    unidadeId: string,
    preferencial: boolean,
    ficha: DadosFicha,
    encaminhar: boolean,
    motivo: MotivoRecepcao | null = null
): Promise<void> {
    const atendimentoId = await gerarSenha(supabase, unidadeId, preferencial)
    const especialidadesIds = ficha.especialidades.map((e) => e.id)

    const { error: erroFicha } = await supabase.rpc("registrar_dados_ficha_novo", {
        p_atendimento_id: atendimentoId,
        p_sequencial: ficha.sequencial,
        p_paciente_nome: ficha.nome,
        p_paciente_cpf: ficha.cpf,
        p_paciente_nascimento: ficha.nascimento,
        p_paciente_rg: ficha.rg,
        p_paciente_cargo: ficha.cargo,
        p_paciente_setor: ficha.setor,
        p_empresa_razao: ficha.razaoSocial,
        p_empresa_cnpj: ficha.cnpj,
        p_codigo_empresa: ficha.codigoEmpresa,
        p_especialidades_ids: especialidadesIds,
        p_exames_nomes: ficha.exames,
        p_observacao: motivo ? `${OBSERVACAO_TOTEM}: ${TEXTO_MOTIVO[motivo]}` : OBSERVACAO_TOTEM,
        p_unidade_id: unidadeId,
        p_encaixe: ficha.encaixe,
        p_tipo_exame: ficha.tipoExame,
        p_codigo_funcionario: ficha.codigoFuncionario,
    })
    if (erroFicha) throw erroFicha

    await gravarAlertas(supabase, atendimentoId, ficha)

    if (!encaminhar) return
    const { error: erroFinal } = await supabase.rpc("finalizar_recepcao_novo", {
        p_atendimento_id: atendimentoId,
        p_especialidades_ids: especialidadesIds,
    })
    if (erroFinal) throw erroFinal
}

// ---------------------------------------------------------------- ficha do SOC

type AnaliseFicha =
    | { ok: true; ficha: DadosFicha }
    | { ok: false; motivo: MotivoRecepcao; ficha: DadosFicha | null }

/** Confere se a ficha importada pode ir direto às salas. */
async function analisarFicha(
    supabase: SupabaseClient,
    unidadeId: string,
    cpf: string,
    agendado: LinhaAgenda,
    sequencial: string,
    bruta: FichaSoc,
    /** A ficha é de hoje com certeza (achada no SOC pela data ou criada agora). */
    fichaDeHoje: boolean
): Promise<AnaliseFicha> {
    const dados = bruta.dados_gerais || {}
    const examesRecebidos = bruta.exames || []
    const hoje = hojeIso()

    const base: DadosFicha = {
        sequencial: texto(dados.sequencial_ficha) || sequencial,
        nome: nomeProprio(dados.nome) || nomeProprio(agendado.nome),
        cpf,
        nascimento: dataIso(dados.data_nascimento),
        rg: texto(dados.rg),
        cargo: texto(dados.cargo),
        setor: texto(dados.setor),
        razaoSocial: texto(dados.razao_social) || texto(agendado.nome_empresa),
        cnpj: texto(dados.cnpj),
        codigoEmpresa: texto(examesRecebidos[0]?.codigo_empresa) || texto(agendado.codigo_empresa),
        codigoFuncionario: texto(dados.codigo_funcionario) || texto(agendado.codigo_funcionario),
        tipoExame: texto(dados.tipo_aso),
        exames: [],
        especialidades: [],
        encaixe: false,
        // Como na recepção: ficha sem médico responsável pelo PCMSO.
        alertas: "medico_coordenador" in dados && !texto(dados.medico_coordenador)
            ? [{ tipo: "sem_medico", texto: "Ficha sem médico responsável pelo PCMSO" }]
            : [],
    }

    if (texto(dados.cpf).replace(/\D/g, "") !== cpf) return { ok: false, motivo: "ficha_divergente", ficha: null }
    // Sequencial guardado na agenda pode ser de outro dia: exige um exame com a data de hoje.
    if (!fichaDeHoje && !examesRecebidos.some((ex) => dataIso(ex.data_exame) === hoje)) return { ok: false, motivo: "ficha_de_outro_dia", ficha: base }

    // Mesma regra da recepção: só exames do dia ou sem data.
    const doDia = examesRecebidos
        .filter((ex) => !ex.data_exame || dataIso(ex.data_exame) === hoje)
        .map((ex) => ({ exame: texto(ex.nome_exame), data: ex.data_exame ? String(ex.data_exame) : null }))
    return escolherSalas(supabase, unidadeId, base, doDia)
}

/**
 * Fica só com os exames cadastrados no sistema e escolhe as salas (Triagem e as
 * especialidades desses exames). Sem sala: vai à recepção com os exames.
 */
async function escolherSalas(
    supabase: SupabaseClient,
    unidadeId: string,
    base: DadosFicha,
    examesRecebidos: { exame: string; data: string | null }[]
): Promise<AnaliseFicha> {
    const [{ data: examesCadastrados, error: erroExames }, { data: especialidadesData, error: erroEsp }] = await Promise.all([
        supabase.from("exames").select("nome"),
        supabase.from("especialidades").select("id, nome, exames(nome)").eq("unidade_id", unidadeId),
    ])
    if (erroExames || erroEsp) throw erroExames ?? erroEsp

    const oficiais = new Set((examesCadastrados || []).map((e) => normalizarTexto(e.nome)))
    const exames = examesRecebidos.filter((ex) => oficiais.has(normalizarTexto(ex.exame)))

    const especialidades = (especialidadesData || []) as Especialidade[]
    // Exames da ficha sem sala: não cadastrados ou sem especialidade da unidade (Kanban).
    const comSala = new Set(especialidades.flatMap((esp) => (esp.exames || []).map((ex) => normalizarTexto(ex.nome))))
    const foraDoKanban = examesRecebidos.map((ex) => texto(ex.exame)).filter((nome) => nome && !comSala.has(normalizarTexto(nome)))
    if (foraDoKanban.length > 0) {
        base = {
            ...base,
            alertas: [...base.alertas, { tipo: "exames_fora_kanban", texto: `Exames sem sala no Kanban: ${Array.from(new Set(foraDoKanban)).join(", ")}` }],
        }
    }

    const nomesExames = new Set(exames.map((e) => normalizarTexto(e.exame)))
    const triagem = especialidades.find((e) => e.nome.toLowerCase().includes("triagem"))
    const porExame = especialidades.filter((esp) => esp.exames?.some((ex) => nomesExames.has(normalizarTexto(ex.nome))))
    // Sem sala: a recepção recebe a ficha com os exames que vieram, para escolher as salas.
    if (exames.length === 0 || porExame.length === 0) return { ok: false, motivo: "sem_exames", ficha: { ...base, exames } }

    const selecionadas = Array.from(new Map([...(triagem ? [triagem] : []), ...porExame].map((e) => [e.id, e])).values())
    return { ok: true, ficha: { ...base, exames, especialidades: selecionadas } }
}

function fichaDaAgenda(cpf: string, agendado: LinhaAgenda): DadosFicha {
    return {
        sequencial: null,
        nome: nomeProprio(agendado.nome),
        cpf,
        nascimento: null,
        rg: "",
        cargo: "",
        setor: "",
        razaoSocial: texto(agendado.nome_empresa),
        cnpj: "",
        codigoEmpresa: texto(agendado.codigo_empresa),
        codigoFuncionario: texto(agendado.codigo_funcionario),
        tipoExame: ROTULO_COMPROMISSO[Number(agendado.tipo_compromisso)] ?? "",
        exames: [],
        especialidades: [],
        encaixe: false,
        alertas: [],
    }
}

function fichaDoCadastro(cpf: string, f: FuncionarioSoc): DadosFicha {
    return {
        sequencial: null,
        nome: nomeProprio(f.nome),
        cpf,
        nascimento: dataIso(f.data_nascimento),
        rg: "",
        cargo: texto(f.cargo),
        setor: texto(f.setor),
        razaoSocial: texto(f.nome_empresa),
        cnpj: "",
        codigoEmpresa: texto(f.codigo_empresa),
        codigoFuncionario: texto(f.codigo),
        tipoExame: "",
        exames: [],
        especialidades: [],
        encaixe: true,
        alertas: [],
    }
}

// ---------------------------------------------------------------- confirmação

/** Segunda etapa: cria o atendimento. */
export async function confirmarTotem(
    supabase: SupabaseClient,
    unidadeId: string,
    cpfInformado: unknown,
    preferencial: boolean,
    soc: ServicosSoc
): Promise<RespostaConfirmacao> {
    const cpf = normalizarCpf(cpfInformado)
    if (!cpf) return { situacao: "cpf_invalido" }

    const agenda = await buscarAgenda(supabase, unidadeId, cpf)
    const nome = primeiroNome(agenda[0]?.nome)
    if (agenda.some((a) => a.atendimento_id)) return { situacao: "ja_registrado", primeiroNome: nome }

    const balcao = (motivo: MotivoRecepcao, nomeExibido = nome): RespostaConfirmacao => {
        console.warn(`Totem: orientado ao balcão (${motivo})`)
        return { situacao: "balcao", primeiroNome: nomeExibido, motivo }
    }

    /** Registra com o nome e deixa aguardando a recepção. */
    const aguardarRecepcao = async (motivo: MotivoRecepcao, ficha: DadosFicha): Promise<RespostaConfirmacao> => {
        console.warn(`Totem: aguardando recepção (${motivo})`)
        try {
            ficha = await comAlertaFormulario(supabase, unidadeId, ficha, soc)
            await registrarAtendimento(supabase, unidadeId, preferencial, ficha, false, motivo)
            return { situacao: "aguardar_recepcao", primeiroNome: primeiroNome(ficha.nome) ?? nome, motivo }
        } catch (error) {
            console.error("Totem: erro ao registrar para a recepção:", error)
            return balcao("falha_sistema", primeiroNome(ficha.nome) ?? nome)
        }
    }

    // ------------------------------------------------ fora da agenda: encaixe
    if (agenda.length === 0) {
        if (!soc.cadastroPorCpf) return balcao("fora_da_agenda", null)
        let funcionarios: FuncionarioSoc[]
        try {
            funcionarios = await soc.cadastroPorCpf(cpf)
        } catch (error) {
            console.error("Totem: erro no cadastro por CPF:", error)
            return balcao("falha_soc", null)
        }
        const ativos = funcionarios.filter((f) => !/inativ|demit|afast/i.test(texto(f.situacao)))
        const escolhido = ativos[0] ?? funcionarios[0]
        if (!escolhido || !texto(escolhido.nome)) return balcao("nao_encontrado_soc", null)
        return aguardarRecepcao("fora_da_agenda", fichaDoCadastro(cpf, escolhido))
    }

    if (agenda.length > 1) return aguardarRecepcao("agenda_duplicada", fichaDaAgenda(cpf, agenda[0]))
    const agendado = agenda[0]

    /** Importa e confere a ficha; null em falha do SOC. */
    const importarEAnalisar = async (sequencial: string, fichaDeHoje: boolean): Promise<AnaliseFicha | null> => {
        try {
            const bruta = await soc.importarFicha(sequencial)
            // Ficha de hoje ainda sem data de resultado: a importação volta vazia.
            if (fichaDeHoje && !texto(bruta.dados_gerais?.cpf)) throw new Error("importação sem os dados da ficha")
            return await analisarFicha(supabase, unidadeId, cpf, agendado, sequencial, bruta, fichaDeHoje)
        } catch (error) {
            console.error("Totem: erro ao importar a ficha:", error)
            return null
        }
    }

    const codigoEmpresa = texto(agendado.codigo_empresa)
    const codigoFuncionario = texto(agendado.codigo_funcionario)

    // ------------------------------------------------ 1. ficha de hoje já existe no SOC?
    // Consulta o Pedido de Exame do dia (como a sincronização de agendamentos).
    // undefined = não foi possível consultar; null = consultou e não há ficha hoje.
    let fichaDeHoje: FichaDoDia | null | undefined
    if (soc.fichasDoDia && codigoEmpresa && codigoFuncionario) {
        try {
            const fichas = await soc.fichasDoDia({ codigoEmpresa, codigoFuncionario })
            fichaDeHoje = fichas[fichas.length - 1] ?? null
        } catch (error) {
            console.error("Totem: erro ao buscar a ficha do dia:", error)
        }
    }

    /** Ficha que existe no SOC, mas sem a resposta do fluxo: segue com os exames dela. */
    const pedidoDaFicha = (ficha: FichaDoDia): PedidoCriado => ({
        ...ficha, semMedico: false, falhasResultado: [], falhaAso: null, asoSemParecer: false, semConfirmacao: true,
    })

    let analise: AnaliseFicha | null = null
    let pedido: PedidoCriado | null = null
    if (fichaDeHoje) {
        analise = await importarEAnalisar(fichaDeHoje.sequencial, true)
        if (!analise) pedido = pedidoDaFicha(fichaDeHoje)
    } else if (fichaDeHoje === undefined && agendado.sequencial_ficha) {
        // Sem a consulta do dia: usa o sequencial guardado pela sincronização.
        analise = await importarEAnalisar(String(agendado.sequencial_ficha), false)
        if (!analise) return aguardarRecepcao("falha_soc", fichaDaAgenda(cpf, agendado))
    }

    // ------------------------------------------------ 2. sem ficha de hoje -> cria no SOC
    const fichaBasica = (analise && !analise.ok && analise.ficha) || fichaDaAgenda(cpf, agendado)
    const semFichaDoDia = !pedido && (!analise || (!analise.ok && analise.motivo === "ficha_de_outro_dia"))
    if (semFichaDoDia) {
        const tipoExame = tipoExameSoc(agendado.tipo_compromisso)
        if (!soc.incluirPedidoExame) return aguardarRecepcao("sem_ficha", fichaBasica)
        if (!tipoExame) return aguardarRecepcao("tipo_exame_desconhecido", fichaBasica)
        if (!codigoEmpresa || !codigoFuncionario) return aguardarRecepcao("sem_ficha", fichaBasica)

        try {
            pedido = await soc.incluirPedidoExame({ codigoEmpresa, codigoFuncionario, tipoExame })
        } catch (error) {
            console.error("Totem: erro ao criar a ficha no SOC:", error)
            // O fluxo pode ter parado depois de criar a ficha: procura antes de desistir.
            try {
                const fichas = (await soc.fichasDoDia?.({ codigoEmpresa, codigoFuncionario })) ?? []
                const criada = fichas[fichas.length - 1]
                if (criada) {
                    console.warn(`Totem: ficha ${criada.sequencial} achada no SOC depois da falha`)
                    pedido = pedidoDaFicha(criada)
                }
            } catch (erroBusca) {
                console.error("Totem: erro ao procurar a ficha depois da falha:", erroBusca)
            }
            if (!pedido) return aguardarRecepcao("falha_pedido_exame", fichaBasica)
        }
    }

    // ------------------------------------------------ 3. monta a ficha nova
    if (pedido) {
        // A importação por sequencial (workflow da recepção) não acha a ficha recém-criada,
        // que ainda não tem data de resultado nos exames: a ficha é montada com o cadastro
        // do SOC por CPF (setor, cargo, nascimento) e os exames enviados no pedido.
        const alertasPedido: AlertaTotem[] = []
        if (pedido.semMedico) alertasPedido.push({ tipo: "sem_medico", texto: "Ficha criada no SOC sem médico (código do médico vazio em Integrações)" })
        if (pedido.falhasResultado.length > 0) {
            alertasPedido.push({ tipo: "data_resultado", texto: `Data de resultado não gravada no SOC: ${pedido.falhasResultado.map((f) => f.exame).join(", ")}` })
        }
        if (pedido.falhaAso) {
            alertasPedido.push({ tipo: "aso", texto: "ASO não gravado no SOC: preencher parecer, médico e \"Imprime os exames não pertencentes a esta ficha?\"" })
        } else if (pedido.asoSemParecer) {
            alertasPedido.push({ tipo: "aso", texto: "ASO sem o parecer APTO: o SOC não aceita com exame sem data de resultado" })
        } else if (pedido.semConfirmacao) {
            alertasPedido.push({ tipo: "aso", texto: "Conferir no SOC o ASO e a data de resultado: o totem não recebeu a confirmação" })
        }
        let dados: DadosFicha = { ...fichaBasica, sequencial: pedido.sequencial, alertas: [...fichaBasica.alertas, ...alertasPedido] }
        if (soc.cadastroPorCpf) {
            try {
                const cadastro = (await soc.cadastroPorCpf(cpf))
                    .find((f) => texto(f.codigo) === codigoFuncionario && texto(f.codigo_empresa) === codigoEmpresa)
                if (cadastro) {
                    dados = {
                        ...dados,
                        nascimento: dataIso(cadastro.data_nascimento) ?? dados.nascimento,
                        cargo: texto(cadastro.cargo) || dados.cargo,
                        setor: texto(cadastro.setor) || dados.setor,
                        razaoSocial: texto(cadastro.nome_empresa) || dados.razaoSocial,
                    }
                }
            } catch (error) {
                console.error("Totem: erro no cadastro por CPF da ficha nova:", error)
            }
        }
        const examesPedido = pedido.exames.map((nome) => ({ exame: texto(nome).replace(/\.$/, "").trim(), data: null }))
        try {
            analise = await escolherSalas(supabase, unidadeId, dados, examesPedido)
        } catch (error) {
            console.error("Totem: erro ao escolher as salas:", error)
            return aguardarRecepcao("falha_sistema", dados)
        }
    }

    if (!analise) return aguardarRecepcao("sem_ficha", fichaDaAgenda(cpf, agendado))
    if (!analise.ok) return aguardarRecepcao(analise.motivo, analise.ficha ?? fichaDaAgenda(cpf, agendado))

    try {
        const ficha = await comAlertaFormulario(supabase, unidadeId, analise.ficha, soc)
        await registrarAtendimento(supabase, unidadeId, preferencial, ficha, true)
        return { situacao: "encaminhado", primeiroNome: primeiroNome(ficha.nome) ?? nome, salas: ficha.especialidades.map((e) => e.nome) }
    } catch (error) {
        console.error("Totem: erro ao registrar o atendimento:", error)
        return balcao("falha_sistema")
    }
}
