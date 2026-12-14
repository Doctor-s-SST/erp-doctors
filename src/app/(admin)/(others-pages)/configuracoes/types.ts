export interface EspecialidadeConfiguracao {
    id: string;
    nome: string;
}

export interface UsuarioConfiguracao {
    id: string;
    first_name?: string | null;
    last_name?: string | null;
    full_name: string;
    email?: string | null;
    role?: string | null;
    ativo?: boolean | null;
    especialidade_id?: string | null;
    especialidade_nome: string;
    unidade_id?: string | null;
    [campo: string]: unknown;
}

export interface GrupoEspecialidadeItemConfiguracao {
    id: string;
    especialidade_id: string;
    obrigatoria?: boolean;
    excludente?: boolean;
    especialidades: EspecialidadeConfiguracao;
}

export interface GrupoEspecialidadeConfiguracao {
    id: string;
    nome: string;
    ativo?: boolean;
    tipo_filtro: "todos" | "algum" | "obrigatorio_mais_algum" | "apenas_do_grupo";
    exibir_fila?: boolean | null;
    exibir_dashboard?: boolean | null;
    especialidade_fila_id?: string | null;
    grupo_especialidade_itens: GrupoEspecialidadeItemConfiguracao[];
}

export interface VinculoEspecialidade {
    id: string;
    especialidade_id: string;
}

export interface SalaConfiguracao {
    id: string;
    numero: string | number;
    andar: number;
    sala_especialidades: VinculoEspecialidade[];
    especialidades: string[];
}

export interface ProfissionalConfiguracao {
    id: string;
    nome: string;
    recepcao: boolean;
    ativo: boolean;
    hora_inicio?: string | null;
    hora_fim?: string | null;
    profissional_especialidades: VinculoEspecialidade[];
}

export interface UnidadeConfiguracao {
    id: string;
    nome?: string | null;
    flag?: string | null;
    cnpj?: string | null;
    razao_social?: string | null;
    endereco?: string | null;
    numero?: string | null;
    complemento?: string | null;
    bairro?: string | null;
    cidade?: string | null;
    estado?: string | null;
    cep?: string | null;
    logo_url?: string | null;
    logo_icone_url?: string | null;
    tempo_meta_recepcao_minutos?: number | null;
    tolerancia_meta_recepcao_percentual?: number | null;
    alertas_tempo_ativos?: boolean | null;
    tempo_alerta_espera_minutos?: number | null;
    tempo_alerta_atendimento_minutos?: number | null;
    alerta_paciente_parado_ativo?: boolean | null;
    alerta_atendimento_prolongado_ativo?: boolean | null;
    alerta_recepcao_prolongada_ativo?: boolean | null;
    tempo_finalizacao_encaixe_minutos?: number | null;
    prioridade_fila?: "chegada" | "agendamento" | null;
    totem_meses_antecedencia?: number | null;
    totem_exames_padrao?: string[] | null;
    totem_gravar_data_resultado?: boolean | null;
    totem_exames_sem_data_resultado?: string[] | null;
    totem_riscos_formulario?: string[] | null;
}
