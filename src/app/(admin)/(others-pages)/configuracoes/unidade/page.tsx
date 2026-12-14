"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

import {
    BellRing,
    Building2,
    CalendarClock,
    Clock,
    ImagePlus,
    Loader2,
    Save,
    ShieldCheck,
    ImageIcon,
    Search,
    MonitorSmartphone,
    Plus,
    X,
} from "lucide-react";

import { toast } from "sonner";
import { riscosQueExigemFormulario, type FuncionarioComRiscos } from "@/lib/totem";
import type { UnidadeConfiguracao } from "../types";
import { formatarCEP, formatarCNPJ, somenteNumeros, validarArquivoLogo } from "./utils";
import { mensagemErroConfiguracao } from "../utils";

type Aba = "empresa" | "atendimento" | "totem";
type ListaExamesTotem = "totem_exames_padrao" | "totem_exames_sem_data_resultado" | "totem_riscos_formulario";

export default function UnidadeConfigPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [uploadingLogo, setUploadingLogo] = useState(false);
    const [uploadingCompacta, setUploadingCompacta] = useState(false);

    const [unidade, setUnidade] = useState<UnidadeConfiguracao | null>(null);

    // Abas da configuração: dados da empresa ou parâmetros do atendimento.
    // As duas compartilham o mesmo formulário e o mesmo botão Salvar.
    // A aba fica no endereço (#atendimento, #totem) para continuar aberta depois do
    // recarregamento que o Salvar faz. O servidor sempre mostra o carregando
    // primeiro, então ler o endereço aqui não gera diferença na hidratação.
    const [aba, setAba] = useState<Aba>(() => {
        const hash = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
        return hash === "atendimento" || hash === "totem" ? hash : "empresa";
    });

    const trocarAba = (valor: Aba) => {
        setAba(valor);
        window.history.replaceState(null, "", valor === "empresa" ? window.location.pathname : `#${valor}`);
    };

    // Exames das listas do totem sendo digitados (antes de "Adicionar").
    const [novoExame, setNovoExame] = useState<Record<ListaExamesTotem, string>>({
        totem_exames_padrao: "",
        totem_exames_sem_data_resultado: "",
        totem_riscos_formulario: "",
    });

    // Consulta dos riscos de um CPF no SOC (só para conferir a configuração).
    const [cpfRiscos, setCpfRiscos] = useState("");
    const [consultandoRiscos, setConsultandoRiscos] = useState(false);
    const [funcionariosRiscos, setFuncionariosRiscos] = useState<FuncionarioComRiscos[] | null>(null);

    const [form, setForm] = useState({
        nome: "",
        flag: "",
        cnpj: "",
        razao_social: "",
        endereco: "",
        numero: "",
        complemento: "",
        bairro: "",
        cidade: "",
        estado: "",
        cep: "",
        logo_url: "",
        logo_icone_url: "",
        tempo_meta_recepcao_minutos: "",
        tolerancia_meta_recepcao_percentual: "20",
        alertas_tempo_ativos: true,
        tempo_alerta_espera_minutos: "10",
        tempo_alerta_atendimento_minutos: "10",
        alerta_paciente_parado_ativo: true,
        alerta_atendimento_prolongado_ativo: true,
        alerta_recepcao_prolongada_ativo: true,
        tempo_finalizacao_encaixe_minutos: "30",
        prioridade_fila: "chegada" as "chegada" | "agendamento",
        totem_meses_antecedencia: "1",
        totem_exames_padrao: ["clínico"] as string[],
        totem_gravar_data_resultado: true,
        totem_exames_sem_data_resultado: [] as string[],
        totem_riscos_formulario: [] as string[],
    });

    // =========================================
    // CARREGA UNIDADE ATIVA
    // =========================================
    const carregarUnidade = async () => {
        try {
            setLoading(true);

            const {
                data: { user },
            } = await supabase.auth.getUser();

            if (!user) return;

            const { data: profile } = await supabase
                .from("profiles")
                .select("unidade_id")
                .eq("id", user.id)
                .single();

            if (!profile?.unidade_id) return;

            const { data: unidadeData, error } = await supabase
                .from("unidades")
                .select("*")
                .eq("id", profile.unidade_id)
                .single();

            if (error) throw error;

            setUnidade(unidadeData);

            setForm({
                nome: unidadeData.nome || "",
                flag: unidadeData.flag || "",

                cnpj: unidadeData.cnpj || "",
                razao_social: unidadeData.razao_social || "",
                endereco: unidadeData.endereco || "",
                numero: unidadeData.numero || "",
                complemento: unidadeData.complemento || "",
                bairro: unidadeData.bairro || "",
                cidade: unidadeData.cidade || "",
                estado: unidadeData.estado || "",
                cep: unidadeData.cep || "",

                logo_url: unidadeData.logo_url || "",
                logo_icone_url: unidadeData.logo_icone_url || "",

                tempo_meta_recepcao_minutos:
                    unidadeData.tempo_meta_recepcao_minutos != null ? String(unidadeData.tempo_meta_recepcao_minutos) : "",
                tolerancia_meta_recepcao_percentual: String(unidadeData.tolerancia_meta_recepcao_percentual ?? 20),

                alertas_tempo_ativos: unidadeData.alertas_tempo_ativos ?? true,
                tempo_alerta_espera_minutos: String(unidadeData.tempo_alerta_espera_minutos ?? 10),
                tempo_alerta_atendimento_minutos: String(unidadeData.tempo_alerta_atendimento_minutos ?? 10),
                alerta_paciente_parado_ativo: unidadeData.alerta_paciente_parado_ativo ?? true,
                alerta_atendimento_prolongado_ativo: unidadeData.alerta_atendimento_prolongado_ativo ?? true,
                alerta_recepcao_prolongada_ativo: unidadeData.alerta_recepcao_prolongada_ativo ?? true,
                tempo_finalizacao_encaixe_minutos: String(unidadeData.tempo_finalizacao_encaixe_minutos ?? 30),
                prioridade_fila: unidadeData.prioridade_fila === "agendamento" ? "agendamento" : "chegada",
                totem_meses_antecedencia: String(unidadeData.totem_meses_antecedencia ?? 1),
                totem_exames_padrao: Array.isArray(unidadeData.totem_exames_padrao) ? unidadeData.totem_exames_padrao : ["clínico"],
                totem_gravar_data_resultado: unidadeData.totem_gravar_data_resultado ?? true,
                totem_exames_sem_data_resultado: Array.isArray(unidadeData.totem_exames_sem_data_resultado) ? unidadeData.totem_exames_sem_data_resultado : [],
                totem_riscos_formulario: Array.isArray(unidadeData.totem_riscos_formulario) ? unidadeData.totem_riscos_formulario : [],
            });
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        queueMicrotask(() => void carregarUnidade());
    }, []);

    // =========================================
    // VALIDA ARQUIVO
    // =========================================
    // =========================================
    // FUNÇÃO GENÉRICA DE UPLOAD
    // =========================================
    const uploadLogo = async (
        file: File,
        tipo: "logo-expandida" | "logo-compacta"
    ) => {
        if (!unidade) throw new Error("Unidade não carregada.");
        const extensao = file.name.split(".").pop();

        const caminho = `${unidade.id}/${tipo}.${extensao}`;

        const { error } = await supabase.storage
            .from("logos")
            .upload(caminho, file, {
                upsert: true,
            });

        if (error) throw error;

        const {
            data: { publicUrl: url },
        } = supabase.storage
            .from("logos")
            .getPublicUrl(caminho);

        return `${url}?v=${Date.now()}`;
    };

    // =========================================
    // LOGO EXPANDIDA
    // =========================================
    const handleUploadLogo = async (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        try {
            const file = e.target.files?.[0];

            if (!file) return;

            validarArquivoLogo(file);

            setUploadingLogo(true);

            const publicUrl = await uploadLogo(
                file,
                "logo-expandida"
            );

            setForm((prev) => ({
                ...prev,
                logo_url: publicUrl,
            }));

            toast.success("Logo expandida enviada!");
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setUploadingLogo(false);
        }
    };

    // =========================================
    // LOGO COMPACTA
    // =========================================
    const handleUploadCompacta = async (
        e: React.ChangeEvent<HTMLInputElement>
    ) => {
        try {
            const file = e.target.files?.[0];

            if (!file) return;

            validarArquivoLogo(file);

            setUploadingCompacta(true);

            const publicUrl = await uploadLogo(
                file,
                "logo-compacta"
            );

            setForm((prev) => ({
                ...prev,
                logo_icone_url: publicUrl,
            }));

            toast.success("Logo compacta enviada!");
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setUploadingCompacta(false);
        }
    };

    // =========================================
    // SALVAR
    // =========================================
    const handleSalvar = async () => {
        try {
            if (!unidade) throw new Error("Unidade não carregada.");

            const metaRecepcao = form.tempo_meta_recepcao_minutos.trim()
                ? Number(form.tempo_meta_recepcao_minutos.replace(",", "."))
                : null;
            const toleranciaRecepcao = form.tolerancia_meta_recepcao_percentual.trim()
                ? Number(form.tolerancia_meta_recepcao_percentual)
                : 20;

            if (metaRecepcao !== null && (!Number.isFinite(metaRecepcao) || metaRecepcao <= 0)) {
                toast.error("A meta da recepção deve ser maior que zero.");
                return;
            }
            if (!Number.isInteger(toleranciaRecepcao) || toleranciaRecepcao < 0 || toleranciaRecepcao > 500) {
                toast.error("A tolerância da recepção deve ser um número inteiro entre 0 e 500.");
                return;
            }

            const limiteEspera = Number(form.tempo_alerta_espera_minutos);
            const limiteAtendimento = Number(form.tempo_alerta_atendimento_minutos);
            const tempoEncaixe = Number(form.tempo_finalizacao_encaixe_minutos);
            if (!Number.isInteger(tempoEncaixe) || tempoEncaixe < 1 || tempoEncaixe > 240) {
                toast.error("O tempo de finalização do encaixe deve ser um número inteiro entre 1 e 240 minutos.");
                return;
            }
            if (!Number.isInteger(limiteEspera) || limiteEspera < 1 || limiteEspera > 600) {
                toast.error("O limite de paciente parado deve ser um número inteiro entre 1 e 600 minutos.");
                return;
            }
            if (!Number.isInteger(limiteAtendimento) || limiteAtendimento < 1 || limiteAtendimento > 600) {
                toast.error("O limite padrão de atendimento deve ser um número inteiro entre 1 e 600 minutos.");
                return;
            }

            const mesesAntecedencia = Number(form.totem_meses_antecedencia);
            if (!Number.isInteger(mesesAntecedencia) || mesesAntecedencia < 0 || mesesAntecedencia > 24) {
                toast.error("A antecedência do totem deve ser um número inteiro entre 0 e 24 meses.");
                return;
            }

            setSaving(true);

            const { error } = await supabase
                .from("unidades")
                .update({
                    nome: form.nome,
                    flag: form.flag,

                    cnpj: form.cnpj,
                    razao_social: form.razao_social,
                    endereco: form.endereco,
                    numero: form.numero,
                    complemento: form.complemento,
                    bairro: form.bairro,
                    cidade: form.cidade,
                    estado: form.estado,
                    cep: somenteNumeros(form.cep),

                    logo_url: form.logo_url,
                    logo_icone_url: form.logo_icone_url,

                    tempo_meta_recepcao_minutos: metaRecepcao,
                    tolerancia_meta_recepcao_percentual: toleranciaRecepcao,

                    alertas_tempo_ativos: form.alertas_tempo_ativos,
                    tempo_alerta_espera_minutos: limiteEspera,
                    tempo_alerta_atendimento_minutos: limiteAtendimento,
                    alerta_paciente_parado_ativo: form.alerta_paciente_parado_ativo,
                    alerta_atendimento_prolongado_ativo: form.alerta_atendimento_prolongado_ativo,
                    alerta_recepcao_prolongada_ativo: form.alerta_recepcao_prolongada_ativo,
                    tempo_finalizacao_encaixe_minutos: tempoEncaixe,
                    prioridade_fila: form.prioridade_fila,
                    totem_meses_antecedencia: mesesAntecedencia,
                    totem_exames_padrao: form.totem_exames_padrao,
                    totem_gravar_data_resultado: form.totem_gravar_data_resultado,
                    totem_exames_sem_data_resultado: form.totem_exames_sem_data_resultado,
                    totem_riscos_formulario: form.totem_riscos_formulario,
                })
                .eq("id", unidade.id);

            if (error) throw error;

            toast.success("Configurações salvas!");
            location.reload()
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setSaving(false);
        }
    };

    const adicionarExame = (lista: ListaExamesTotem) => {
        const valor = novoExame[lista].trim();
        if (!valor) return;
        const chave = valor.toLowerCase();
        if (!form[lista].some((e) => e.toLowerCase() === chave)) {
            setForm({ ...form, [lista]: [...form[lista], valor] });
        }
        setNovoExame({ ...novoExame, [lista]: "" });
    };

    /** Lista de exames do totem (código SOC ou parte do nome) com Adicionar e remover. */
    const consultarRiscos = async () => {
        const cpf = somenteNumeros(cpfRiscos);
        if (cpf.length !== 11) {
            toast.error("Informe um CPF com 11 dígitos.");
            return;
        }
        try {
            setConsultandoRiscos(true);
            setFuncionariosRiscos(null);
            const resposta = await fetch("/api/totem", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ acao: "riscos", cpf }),
            });
            const corpo = await resposta.json().catch(() => ({}));
            if (!resposta.ok) throw new Error(corpo.error || `Erro ${resposta.status}`);
            if (corpo.situacao === "cpf_invalido") throw new Error("CPF inválido.");
            if (corpo.situacao === "nao_configurado") throw new Error("Integração do totem com o SOC não configurada no servidor.");
            setFuncionariosRiscos(corpo.funcionarios || []);
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setConsultandoRiscos(false);
        }
    };

    const listaExames = (lista: ListaExamesTotem, vazio: string, desabilitada = false, placeholder = "Código SOC ou parte do nome (ex.: clínico)") => (
        <div className={`space-y-2 ${desabilitada ? "opacity-50" : ""}`}>
            <div className="flex gap-2">
                <Input
                    placeholder={placeholder}
                    value={novoExame[lista]}
                    disabled={desabilitada}
                    onChange={(e) => setNovoExame({ ...novoExame, [lista]: e.target.value })}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            adicionarExame(lista);
                        }
                    }}
                    className="h-12"
                />
                <Button type="button" variant="outline" disabled={desabilitada} onClick={() => adicionarExame(lista)} className="h-12">
                    <Plus className="w-4 h-4 mr-1" />
                    Adicionar
                </Button>
            </div>
            <div className="flex flex-wrap gap-2">
                {form[lista].length === 0 && <span className="text-[11px] text-slate-400">{vazio}</span>}
                {form[lista].map((exame) => (
                    <span
                        key={exame}
                        className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:border-gray-800 dark:text-slate-200"
                    >
                        {exame}
                        <button
                            type="button"
                            aria-label={`Remover ${exame}`}
                            disabled={desabilitada}
                            onClick={() => setForm({ ...form, [lista]: form[lista].filter((e) => e !== exame) })}
                            className="text-slate-400 hover:text-red-500"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </span>
                ))}
            </div>
        </div>
    );

    const buscarCep = async (cep: string) => {
        const cepLimpo = cep.replace(/\D/g, '');

        if (cepLimpo.length !== 8) return;

        try {
            const response = await fetch(
                `https://viacep.com.br/ws/${cepLimpo}/json/`
            );

            const data = await response.json();

            if (data.erro) {
                toast.error("CEP não encontrado");
                return;
            }

            setForm(prev => ({
                ...prev,
                endereco: data.logradouro,
                bairro: data.bairro,
                cidade: data.localidade,
                estado: data.estado
            }));

        } catch {
            toast.error("Erro ao consultar CEP");
        }
    };

    // =========================================
    // LOADING
    // =========================================
    if (loading) {
        return (
            <div className="flex items-center justify-center h-[60vh]">
                <Loader2 className="w-8 h-8 animate-spin text-emerald-500" />
            </div>
        );
    }

    return (
        <div className="min-h-fit mt-2 space-y-8 bg-gray-500/20 rounded-xl p-2">
            <div className="w-full mx-auto space-y-5">

                {/* HEADER */}
                <div className="bg-gray-900 rounded-2xl shadow-2xl p-2 flex flex-col md:flex-row justify-between items-center gap-6 border border-gray-600">
                    <div className="flex items-center gap-4">
                        <div className="bg-emerald-500/20 p-3 rounded-xl">
                            <Building2 className="w-5 h-5 text-emerald-400" />
                        </div>

                        <div className="space-y-1">
                            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight uppercase">
                                Configuração da Unidade
                            </h1>
                        </div>
                    </div>

                    <Tabs
                        value={aba}
                        onValueChange={(valor) => trocarAba(valor as Aba)}
                        className="bg-gray-800 p-1 rounded-lg border border-gray-700"
                    >
                        <TabsList className="bg-transparent h-8 gap-1">
                            <TabsTrigger value="empresa" className="data-[state=active]:bg-emerald-600 text-[10px] uppercase text-white font-bold">
                                <Building2 className="w-3.5 h-3.5 mr-1" />
                                Empresa
                            </TabsTrigger>
                            <TabsTrigger value="atendimento" className="data-[state=active]:bg-amber-600 text-[10px] uppercase text-white font-bold">
                                <Clock className="w-3.5 h-3.5 mr-1" />
                                Atendimento
                            </TabsTrigger>
                            <TabsTrigger value="totem" className="data-[state=active]:bg-blue-600 text-[10px] uppercase text-white font-bold">
                                <MonitorSmartphone className="w-3.5 h-3.5 mr-1" />
                                Totem
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                </div>

                {/* CARD */}
                <Card className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 overflow-hidden shadow-sm">
                    <CardContent className="p-0">

                        {/* ABA EMPRESA */}
                        {aba === "empresa" && (
                        <div className="px-6 py-4 space-y-10">

                            {/* IDENTIDADE VISUAL */}
                            <div className="space-y-6">

                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-emerald-500" />

                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                        Identidade Visual
                                    </h2>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">

                                    {/* LOGO EXPANDIDA */}
                                    <div className="space-y-4">

                                        <div className="space-y-1">
                                            <h3 className="text-[10px] font-black uppercase text-slate-500">
                                                Logo Expandida
                                            </h3>

                                            <p className="text-[10px] text-slate-400 uppercase font-bold">
                                                Sidebar aberta / login
                                            </p>
                                        </div>

                                        {/* PREVIEW */}
                                        <div className="w-full h-40 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                                            {form.logo_url ? (
                                                <img
                                                    src={form.logo_url}
                                                    alt="Logo"
                                                    className="w-full h-full object-contain p-6"
                                                />
                                            ) : (
                                                <ImageIcon className="w-10 h-10 text-slate-400" />
                                            )}
                                        </div>

                                        {/* BOTÃO */}
                                        <div className="flex flex-col gap-2">
                                            <label
                                                htmlFor="logo-upload"
                                                className="cursor-pointer"
                                            >
                                                <div className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all">
                                                    {uploadingLogo ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        <ImagePlus className="w-4 h-4" />
                                                    )}

                                                    Upload Logo Expandida
                                                </div>
                                            </label>

                                            <input
                                                id="logo-upload"
                                                type="file"
                                                accept="image/png,image/svg+xml,image/jpeg"
                                                className="hidden"
                                                onChange={handleUploadLogo}
                                            />

                                            <p className="text-[10px] text-slate-400 font-bold uppercase">
                                                Logo horizontal da clínica (recomendado: 150 x 150px • PNG transparente ou SVG)
                                            </p>
                                        </div>
                                    </div>

                                    {/* LOGO COMPACTA */}
                                    <div className="space-y-4">

                                        <div className="space-y-1">
                                            <h3 className="text-[10px] font-black uppercase text-slate-500">
                                                Logo Compacta
                                            </h3>

                                            <p className="text-[10px] text-slate-400 uppercase font-bold">
                                                Sidebar recolhida
                                            </p>
                                        </div>

                                        {/* PREVIEW */}
                                        <div className="w-full h-40 rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-slate-50 dark:bg-slate-800 flex items-center justify-center overflow-hidden">
                                            {form.logo_icone_url ? (
                                                <img
                                                    src={form.logo_icone_url}
                                                    alt="Logo Compacta"
                                                    className="w-24 h-24 object-contain"
                                                />
                                            ) : (
                                                <ImageIcon className="w-10 h-10 text-slate-400" />
                                            )}
                                        </div>

                                        {/* BOTÃO */}
                                        <div className="flex flex-col gap-2">
                                            <label
                                                htmlFor="logo-compacta-upload"
                                                className="cursor-pointer"
                                            >
                                                <div className="h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-widest transition-all">
                                                    {uploadingCompacta ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        <ImagePlus className="w-4 h-4" />
                                                    )}

                                                    Upload Logo Compacta
                                                </div>
                                            </label>

                                            <input
                                                id="logo-compacta-upload"
                                                type="file"
                                                accept="image/png,image/svg+xml,image/jpeg"
                                                className="hidden"
                                                onChange={handleUploadCompacta}
                                            />

                                            <p className="text-[10px] text-slate-400 font-bold uppercase">
                                                Ícone reduzido da clínica (recomendado: 128px x 128px • PNG transparente ou SVG)
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* DADOS */}
                            <div className="space-y-5">

                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-blue-500" />

                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                        Dados da Empresa
                                    </h2>
                                </div>


                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                                    {/* NOME FANTASIA */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Nome Fantasia (exibido no sistema)
                                        </label>

                                        <Input
                                            value={form.nome}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    nome: e.target.value,
                                                })
                                            }
                                            className="h-12 text-[11px] font-black border-gray-300 dark:border-gray-700"
                                        />
                                    </div>

                                    {/* RAZÃO SOCIAL  */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Razão Social (usado na ficha de atendimento e declarações)
                                        </label>

                                        <Input
                                            value={form.razao_social}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    razao_social: e.target.value,
                                                })
                                            }
                                            className="h-12 text-[11px] font-black border-gray-300 dark:border-gray-700"
                                        />
                                    </div>

                                    {/* CNPJ */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            CNPJ (usado em declarações)
                                        </label>

                                        <Input
                                            value={formatarCNPJ(form.cnpj)}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    cnpj: formatarCNPJ(e.target.value),
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>


                                    {/* FLAG */}
                                    <div className="space-y-2">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Sigla / Código
                                        </label>

                                        <Input
                                            value={form.flag}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    flag: e.target.value.toUpperCase(),
                                                })
                                            }
                                            className="h-12 text-[11px] font-black border-gray-300 dark:border-gray-700"
                                        />
                                    </div>
                                </div>

                            </div>

                            {/* ENDERECO */}
                            <div className="space-y-5">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-orange-500" />
                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                        Endereço
                                    </h2>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                                    {/* CEP */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            CEP
                                        </label>

                                        <Input
                                            value={formatarCEP(form.cep)}
                                            onChange={(e) => {
                                                setForm({
                                                    ...form,
                                                    cep: formatarCEP(e.target.value),
                                                })

                                                buscarCep(e.target.value)

                                            }
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Endereço */}
                                    <div className="md:col-span-3">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Endereço
                                        </label>

                                        <Input
                                            value={form.endereco}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    endereco: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Número */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Número
                                        </label>

                                        <Input
                                            value={form.numero}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    numero: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Complemento */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Complemento
                                        </label>

                                        <Input
                                            value={form.complemento}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    complemento: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Bairro */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Bairro
                                        </label>

                                        <Input
                                            value={form.bairro}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    bairro: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Cidade */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Cidade
                                        </label>

                                        <Input
                                            value={form.cidade}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    cidade: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>

                                    {/* Estado */}
                                    <div className="">
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Estado
                                        </label>

                                        <Input
                                            value={form.estado}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    estado: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                    </div>
                                </div>
                            </div>

                        </div>
                        )}

                        {/* ABA ATENDIMENTO: METAS DA GESTÃO DE PRODUTIVIDADE */}
                        {aba === "atendimento" && (
                        <div className="space-y-3 px-6 py-6">
                            {/* PRIORIDADE NAS FILAS */}
                            <div className="space-y-3 border-b border-gray-200 pb-6 dark:border-gray-800">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <CalendarClock className="w-4 h-4 text-blue-500" />
                                        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                            Prioridade nas filas
                                        </h2>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                        Define a ordem da Chamada de Senhas e das filas das especialidades. O horário agendado é reconhecido depois que a ficha do paciente é salva.
                                    </p>
                                </div>
                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:max-w-3xl">
                                    {([
                                        ["chegada", "Por tempo de espera", "Todos os pacientes seguem por tempo de espera (quem chegou primeiro é chamado primeiro), com ou sem agendamento no SOC."],
                                        ["agendamento", "Agendados no SOC primeiro", "Entre os que aguardam, os agendados com horário são chamados primeiro, sempre pelo horário agendado (mesmo antes de dar a hora; quem chegou atrasado mantém a vez). Depois, os demais por tempo de espera: sem agendamento e agendados sem horário."],
                                    ] as const).map(([valor, titulo, descricao]) => (
                                        <label
                                            key={valor}
                                            className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${form.prioridade_fila === valor ? "border-blue-500 bg-blue-50 dark:bg-blue-500/10" : "border-gray-200 dark:border-gray-800"}`}
                                        >
                                            <input
                                                type="radio"
                                                name="prioridade_fila"
                                                checked={form.prioridade_fila === valor}
                                                onChange={() => setForm({ ...form, prioridade_fila: valor })}
                                                className="mt-0.5 h-4 w-4"
                                            />
                                            <span>
                                                <span className="block text-xs font-bold uppercase text-slate-700 dark:text-slate-200">{titulo}</span>
                                                <span className="block text-[11px] text-slate-500">{descricao}</span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* FINALIZAÇÃO DO ENCAIXE */}
                            <div className="space-y-3 border-b border-gray-200 pb-6 dark:border-gray-800">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <Clock className="w-4 h-4 text-emerald-500" />
                                        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                            Finalização do encaixe na recepção
                                        </h2>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                        Tempo do contador ao finalizar um encaixe na Chamada de Senhas (o atendimento normal usa 30 segundos). O contador fica gravado: continua mesmo se a tela for recarregada ou fechada.
                                    </p>
                                </div>
                                <div className="lg:max-w-[16rem]">
                                    <label className="text-[10px] font-black uppercase text-slate-500">
                                        Encaixe (min)
                                    </label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={240}
                                        step={1}
                                        value={form.tempo_finalizacao_encaixe_minutos}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                tempo_finalizacao_encaixe_minutos: e.target.value,
                                            })
                                        }
                                        className="h-12"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-amber-500" />
                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                        Meta de atendimento da recepção
                                    </h2>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Usada no farol da Gestão de Produtividade do dashboard: verde até a meta, amarelo até a meta + tolerância, vermelho acima. Sem meta, a recepção fica sem farol. As metas das especialidades ficam no Kanban.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-xl">
                                <div>
                                    <label className="text-[10px] font-black uppercase text-slate-500">
                                        Meta (min)
                                    </label>
                                    <Input
                                        type="number"
                                        min={0.5}
                                        step={0.5}
                                        placeholder="Sem meta"
                                        value={form.tempo_meta_recepcao_minutos}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                tempo_meta_recepcao_minutos: e.target.value,
                                            })
                                        }
                                        className="h-12"
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-black uppercase text-slate-500">
                                        Tolerância amarela (%)
                                    </label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={500}
                                        step={1}
                                        value={form.tolerancia_meta_recepcao_percentual}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                tolerancia_meta_recepcao_percentual: e.target.value,
                                            })
                                        }
                                        className="h-12"
                                    />
                                </div>
                            </div>

                            {/* ALERTAS DE TEMPO */}
                            <div className="space-y-3 border-t border-gray-200 pt-6 dark:border-gray-800">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <BellRing className="w-4 h-4 text-red-500" />
                                        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                            Alertas de tempo
                                        </h2>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                        Aparecem para o admin em qualquer tela e ficam no sino de notificações do cabeçalho. O atendimento prolongado usa a meta + tolerância da especialidade (Kanban) ou da recepção; sem meta, usa o limite padrão abaixo.
                                    </p>
                                </div>

                                <label className="flex w-fit cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                                    <input
                                        type="checkbox"
                                        checked={form.alertas_tempo_ativos}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                alertas_tempo_ativos: e.target.checked,
                                            })
                                        }
                                        className="h-5 w-5"
                                    />
                                    <span className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                                        Alertas ativos
                                    </span>
                                </label>

                                <div className="space-y-1.5">
                                    <p className="text-[10px] font-black uppercase text-slate-500">Quais alertas mostrar</p>
                                    <div className="flex flex-wrap gap-2">
                                        {([
                                            ["alerta_paciente_parado_ativo", "Paciente parado"],
                                            ["alerta_atendimento_prolongado_ativo", "Atendimento prolongado (especialidade)"],
                                            ["alerta_recepcao_prolongada_ativo", "Atendimento prolongado (recepção)"],
                                        ] as const).map(([campo, rotulo]) => (
                                            <label
                                                key={campo}
                                                className={`flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-800 ${form.alertas_tempo_ativos ? "" : "cursor-not-allowed opacity-50"}`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    disabled={!form.alertas_tempo_ativos}
                                                    checked={form[campo]}
                                                    onChange={(e) => setForm({ ...form, [campo]: e.target.checked })}
                                                    className="h-4 w-4"
                                                />
                                                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">{rotulo}</span>
                                            </label>
                                        ))}
                                    </div>
                                    <p className="text-[10px] text-slate-400">
                                        Desmarcado, o alerta deixa de ser gerado e some do sino de todos.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-xl">
                                    <div>
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Paciente parado (min)
                                        </label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={600}
                                            step={1}
                                            disabled={!form.alertas_tempo_ativos || !form.alerta_paciente_parado_ativo}
                                            value={form.tempo_alerta_espera_minutos}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    tempo_alerta_espera_minutos: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                        <p className="mt-1 text-[10px] text-slate-400">
                                            Tempo sem atendimento em lugar nenhum (recepção ou especialidade).
                                        </p>
                                    </div>

                                    <div>
                                        <label className="text-[10px] font-black uppercase text-slate-500">
                                            Atendimento prolongado, padrão (min)
                                        </label>
                                        <Input
                                            type="number"
                                            min={1}
                                            max={600}
                                            step={1}
                                            disabled={!form.alertas_tempo_ativos || (!form.alerta_atendimento_prolongado_ativo && !form.alerta_recepcao_prolongada_ativo)}
                                            value={form.tempo_alerta_atendimento_minutos}
                                            onChange={(e) =>
                                                setForm({
                                                    ...form,
                                                    tempo_alerta_atendimento_minutos: e.target.value,
                                                })
                                            }
                                            className="h-12"
                                        />
                                        <p className="mt-1 text-[10px] text-slate-400">
                                            Usado quando a especialidade ou a recepção não tem meta.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        )}

                        {/* ABA TOTEM: EXAMES DA FICHA CRIADA PELO TOTEM */}
                        {aba === "totem" && (
                        <div className="space-y-6 px-6 py-6">
                            <div>
                                <div className="flex items-center gap-2">
                                    <MonitorSmartphone className="w-4 h-4 text-blue-500" />
                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">
                                        Exames da ficha criada pelo totem
                                    </h2>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                    Quando o agendado chega sem ficha do dia, o totem cria a ficha no SOC. Os exames vêm do Exporta Dados Exames do Funcionário (todos os exames do funcionário pelos riscos, no tipo de exame) e entram só os que ainda não foram feitos, os vencidos, os que vencem dentro da antecedência abaixo, os pendentes na Convocação de Exames e os exames padrão. No admissional entram todos.
                                </p>
                            </div>

                            <div className="lg:max-w-[16rem]">
                                <label className="text-[10px] font-black uppercase text-slate-500">
                                    Antecipar exames que vencem em até (meses)
                                </label>
                                <Input
                                    type="number"
                                    min={0}
                                    max={24}
                                    step={1}
                                    value={form.totem_meses_antecedencia}
                                    onChange={(e) => setForm({ ...form, totem_meses_antecedencia: e.target.value })}
                                    className="h-12"
                                />
                                <p className="mt-1 text-[10px] text-slate-400">
                                    Conta até o fim do mês. Ex.: 5 em dezembro antecipa o que vence até maio. 0 = só vencidos e os que vencem neste mês.
                                </p>
                            </div>

                            <div className="space-y-2 lg:max-w-xl">
                                <label className="text-[10px] font-black uppercase text-slate-500">
                                    Exames padrão (entram sempre)
                                </label>
                                {listaExames("totem_exames_padrao", "Nenhum exame padrão.")}
                                <p className="text-[10px] text-slate-400">
                                    Só entram se fizerem parte dos exames do funcionário. O nome é comparado sem acento e sem diferenciar maiúsculas.
                                </p>
                            </div>

                            <div className="space-y-3 border-t border-gray-200 pt-6 dark:border-gray-800 lg:max-w-xl">
                                <div>
                                    <h3 className="text-[10px] font-black uppercase text-slate-500">Data de resultado no SOC</h3>
                                    <p className="text-[11px] text-slate-500">
                                        Depois de criar a ficha, o totem grava a data de hoje como Dt. Resultado de cada exame, como no ASO Rápido. Se falhar, a recepção vê o alerta no atendimento.
                                    </p>
                                </div>
                                <label className="flex w-fit cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                                    <input
                                        type="checkbox"
                                        checked={form.totem_gravar_data_resultado}
                                        onChange={(e) => setForm({ ...form, totem_gravar_data_resultado: e.target.checked })}
                                        className="h-5 w-5"
                                    />
                                    <span className="text-xs font-bold uppercase text-slate-700 dark:text-slate-200">
                                        Preencher a data de resultado
                                    </span>
                                </label>
                                <label className="text-[10px] font-black uppercase text-slate-500">
                                    Exames sem data de resultado
                                </label>
                                {listaExames("totem_exames_sem_data_resultado", "Todos os exames recebem a data.", !form.totem_gravar_data_resultado)}
                            </div>

                            <div className="space-y-3 border-t border-gray-200 pt-6 dark:border-gray-800">
                                <div className="lg:max-w-xl">
                                    <h3 className="text-[10px] font-black uppercase text-slate-500">Formulário psicossocial</h3>
                                    <p className="text-[11px] text-slate-500">
                                        Riscos do SOC (Exporta Dados Riscos do Funcionário) que exigem o formulário. Quando o funcionário tem algum deles, o atendimento criado pelo totem mostra o alerta na Chamada de Senhas. Vazio = o totem não consulta os riscos.
                                    </p>
                                </div>
                                <div className="lg:max-w-xl">
                                    {listaExames("totem_riscos_formulario", "Nenhum risco configurado.", false, "Código do risco, código eSocial ou parte do nome")}
                                </div>

                                <div className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-800">
                                    <label className="text-[10px] font-black uppercase text-slate-500">
                                        Conferir os riscos de um funcionário
                                    </label>
                                    <div className="flex gap-2 lg:max-w-xl">
                                        <Input
                                            placeholder="CPF do funcionário"
                                            inputMode="numeric"
                                            value={cpfRiscos}
                                            onChange={(e) => setCpfRiscos(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    void consultarRiscos();
                                                }
                                            }}
                                            className="h-12"
                                        />
                                        <Button type="button" variant="outline" disabled={consultandoRiscos} onClick={() => void consultarRiscos()} className="h-12">
                                            {consultandoRiscos ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4 mr-1" />}
                                            Consultar
                                        </Button>
                                    </div>
                                    <p className="text-[10px] text-slate-400">
                                        Consulta o SOC (cadastro por CPF e riscos). A marcação usa a lista acima, mesmo antes de salvar.
                                    </p>

                                    {funcionariosRiscos && funcionariosRiscos.length === 0 && (
                                        <p className="text-[11px] text-slate-500">CPF não encontrado no SOC.</p>
                                    )}
                                    {funcionariosRiscos?.map((f) => {
                                        const exigem = riscosQueExigemFormulario(f.riscos, form.totem_riscos_formulario);
                                        const codigosExigem = new Set(exigem.map((r) => `${r.codigo}|${r.nome}`));
                                        return (
                                            <div key={`${f.codigoEmpresa}-${f.codigo}`} className="space-y-2 border-t border-gray-100 pt-3 dark:border-gray-800">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{f.nome}</span>
                                                    <span className="text-[11px] text-slate-500">{f.nomeEmpresa} · cód. {f.codigo}{f.situacao ? ` · ${f.situacao}` : ""}</span>
                                                    {!f.erro && (
                                                        <span className={`rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${exigem.length > 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"}`}>
                                                            {exigem.length > 0 ? "Exige formulário" : "Não exige formulário"}
                                                        </span>
                                                    )}
                                                </div>
                                                {f.erro ? (
                                                    <p className="text-[11px] text-red-500">{f.erro}</p>
                                                ) : f.riscos.length === 0 ? (
                                                    <p className="text-[11px] text-slate-500">Sem riscos no SOC (empresas com GHE: o funcionário precisa estar em um grupo).</p>
                                                ) : (
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-left text-[11px]">
                                                            <thead className="text-[10px] uppercase text-slate-400">
                                                                <tr>
                                                                    <th className="py-1 pr-3">Risco</th>
                                                                    <th className="py-1 pr-3">Código</th>
                                                                    <th className="py-1 pr-3">eSocial</th>
                                                                    <th className="py-1 pr-3">Origem</th>
                                                                    <th className="py-1 pr-3">No ASO</th>
                                                                    <th className="py-1">Formulário</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {f.riscos.map((r) => {
                                                                    const exige = codigosExigem.has(`${r.codigo}|${r.nome}`);
                                                                    return (
                                                                        <tr key={`${r.codigo}-${r.nome}`} className={`border-t border-gray-100 dark:border-gray-800 ${exige ? "bg-amber-50 dark:bg-amber-500/10" : ""}`}>
                                                                            <td className="py-1 pr-3 font-bold text-slate-700 dark:text-slate-200">{r.nome}</td>
                                                                            <td className="py-1 pr-3 text-slate-500">{r.codigo}</td>
                                                                            <td className="py-1 pr-3 text-slate-500">{r.codigo_esocial || "—"}</td>
                                                                            <td className="py-1 pr-3 text-slate-500">{r.origem || "—"}</td>
                                                                            <td className="py-1 pr-3 text-slate-500">{r.aplica_aso ? "Sim" : "Não"}</td>
                                                                            <td className="py-1 font-bold">{exige ? <span className="text-amber-600">Exige</span> : <span className="text-slate-400">—</span>}</td>
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                        )}

                        {/* FOOTER */}
                        <div className="pt-4 border-t border-gray-200 dark:border-gray-800 flex justify-end">
                            <Button
                                onClick={handleSalvar}
                                disabled={saving}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white h-12 px-6 text-sm font-black uppercase tracking-widest"
                            >
                                {saving ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <>
                                        <Save className="w-4 h-4 mr-2" />
                                        Salvar Alterações
                                    </>
                                )}
                            </Button>
                        </div>
                    </CardContent>
                </Card >
            </div >
        </div >
    );
}
