"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle, CalendarCheck, CheckCircle2, ClipboardList, Loader2, Minus, Plus, Search, Stethoscope, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { riscosQueExigemFormulario, type FuncionarioComRiscos } from "@/lib/totem";
import { mensagemErroConfiguracao } from "../utils";
import { somenteNumeros } from "./utils";

export type ListaTotem = "totem_exames_padrao" | "totem_exames_sem_data_resultado" | "totem_riscos_formulario";

export interface FormTotem {
    totem_meses_antecedencia: string;
    totem_exames_padrao: string[];
    totem_gravar_data_resultado: boolean;
    totem_exames_sem_data_resultado: string[];
    totem_riscos_formulario: string[];
}

const MESES_MAXIMO = 24;

/** Junta o que foi digitado à lista: aceita vários separados por vírgula ou ponto e vírgula, sem repetir. */
export function juntarItens(atuais: string[], digitado: string): string[] {
    const lista = [...atuais];
    for (const item of digitado.split(/[,;]/).map((t) => t.trim()).filter(Boolean)) {
        if (!lista.some((e) => e.toLowerCase() === item.toLowerCase())) lista.push(item);
    }
    return lista;
}

/** Último dia do mês atual + N meses, por extenso. */
function limiteAntecedencia(meses: number): string {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth() + meses + 1, 0)
        .toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

function mascararCpf(valor: string): string {
    return somenteNumeros(valor).slice(0, 11)
        .replace(/(\d{3})(\d)/, "$1.$2")
        .replace(/(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

function Secao({ icone: Icone, titulo, descricao, acao, children }: {
    icone: LucideIcon;
    titulo: string;
    descricao: string;
    acao?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <section className="rounded-2xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
            <header className="flex items-start gap-3 p-4 sm:p-5">
                <span className="rounded-xl bg-blue-500/10 p-2.5 text-blue-600 dark:text-blue-400">
                    <Icone className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-slate-800 dark:text-slate-100">{titulo}</h2>
                    <p className="mt-0.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{descricao}</p>
                </div>
                {acao}
            </header>
            {children && <div className="space-y-5 px-4 pb-4 sm:px-5 sm:pb-5">{children}</div>}
        </section>
    );
}

function CampoLista({ id, rotulo, ajuda, vazio, placeholder, itens, digitado, onDigitar, onMudar, nomeDoItem }: {
    id: string;
    rotulo: string;
    ajuda: string;
    vazio: string;
    placeholder: string;
    itens: string[];
    digitado: string;
    onDigitar: (valor: string) => void;
    onMudar: (itens: string[]) => void;
    /** Nome conhecido do item, mostrado junto do código. */
    nomeDoItem?: (item: string) => string | undefined;
}) {
    const adicionar = () => {
        if (!digitado.trim()) return;
        onMudar(juntarItens(itens, digitado));
        onDigitar("");
    };

    return (
        <div className="space-y-2">
            <div>
                <label htmlFor={id} className="text-sm font-semibold text-slate-700 dark:text-slate-200">{rotulo}</label>
                <p id={`${id}-ajuda`} className="text-xs text-slate-500 dark:text-slate-400">{ajuda}</p>
            </div>
            <div className="flex gap-2">
                <Input
                    id={id}
                    aria-describedby={`${id}-ajuda`}
                    placeholder={placeholder}
                    value={digitado}
                    onChange={(e) => onDigitar(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") {
                            e.preventDefault();
                            adicionar();
                        }
                    }}
                    className="h-11"
                />
                <Button type="button" variant="outline" disabled={!digitado.trim()} onClick={adicionar} className="h-11">
                    <Plus className="mr-1 h-4 w-4" />
                    Adicionar
                </Button>
            </div>
            {itens.length === 0 ? (
                <p className="text-xs italic text-slate-400">{vazio}</p>
            ) : (
                <ul className="flex flex-wrap gap-2">
                    {itens.map((item) => {
                        const nome = nomeDoItem?.(item);
                        return (
                            <li key={item} className="flex items-center rounded-full bg-blue-100 pl-3 text-sm font-medium text-blue-800 dark:bg-blue-500/15 dark:text-blue-200">
                                {item}{nome && <span className="ml-1 font-normal opacity-75">· {nome}</span>}
                                <button
                                    type="button"
                                    aria-label={`Remover ${item}`}
                                    onClick={() => onMudar(itens.filter((e) => e !== item))}
                                    className="ml-1 rounded-full p-2 opacity-60 hover:bg-blue-200 hover:opacity-100 dark:hover:bg-blue-500/25"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

/** Resultado da conferência de um cadastro: riscos do SOC e se exigem o formulário. */
function RiscosDoFuncionario({ funcionario, configurados, onMudar }: {
    funcionario: FuncionarioComRiscos;
    configurados: string[];
    onMudar: (riscos: string[]) => void;
}) {
    const exigem = riscosQueExigemFormulario(funcionario.riscos, configurados);
    const exige = exigem.length > 0;

    return (
        <article className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700">
            <header className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3 dark:bg-gray-800/60">
                <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{funcionario.nome}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {[funcionario.nomeEmpresa, `Cód. ${funcionario.codigo}`, funcionario.situacao].filter(Boolean).join(" · ")}
                    </p>
                </div>
                {!funcionario.erro && (
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${exige ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"}`}>
                        {exige ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        {exige ? "Exige formulário" : "Não exige formulário"}
                    </span>
                )}
            </header>

            {funcionario.erro ? (
                <p role="alert" className="px-4 py-3 text-sm text-red-600 dark:text-red-400">Não foi possível consultar os riscos: {funcionario.erro}</p>
            ) : funcionario.riscos.length === 0 ? (
                <p className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">
                    O SOC não devolveu riscos. Em empresas com GHE, o funcionário precisa estar vinculado a um grupo.
                </p>
            ) : (
                <ul className="divide-y divide-gray-100 dark:divide-gray-800">
                    {funcionario.riscos.map((risco) => {
                        const marcado = exigem.includes(risco);
                        const pelaLista = !!risco.codigo && configurados.includes(risco.codigo);
                        return (
                            <li key={`${risco.codigo}-${risco.nome}`} className={`flex items-center justify-between gap-3 px-4 py-2.5 ${marcado ? "bg-amber-50 dark:bg-amber-500/10" : ""}`}>
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200">{risco.nome}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {[
                                            risco.codigo && `Código ${risco.codigo}`,
                                            risco.codigo_esocial && `eSocial ${risco.codigo_esocial}`,
                                            risco.origem,
                                            risco.aplica_aso ? "Sai no ASO" : "Não sai no ASO",
                                        ].filter(Boolean).join(" · ")}
                                    </p>
                                </div>
                                {pelaLista ? (
                                    <Button type="button" variant="ghost" size="sm" onClick={() => onMudar(configurados.filter((c) => c !== risco.codigo))}>
                                        Deixar de exigir
                                    </Button>
                                ) : marcado ? (
                                    <span className="shrink-0 text-xs font-semibold text-amber-700 dark:text-amber-300">Já incluído na lista</span>
                                ) : risco.codigo ? (
                                    <Button type="button" variant="outline" size="sm" onClick={() => onMudar(juntarItens(configurados, risco.codigo!))}>
                                        Exigir formulário
                                    </Button>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
            )}
        </article>
    );
}

/** Aba Totem de Configurações > Unidade. O Salvar fica na página. */
export function AbaTotem({ form, onMudar, digitado, onDigitar }: {
    form: FormTotem;
    onMudar: (campos: Partial<FormTotem>) => void;
    /** Texto ainda não adicionado em cada lista (a página junta ao salvar). */
    digitado: Record<ListaTotem, string>;
    onDigitar: (lista: ListaTotem, valor: string) => void;
}) {
    const [cpf, setCpf] = useState("");
    const [consultando, setConsultando] = useState(false);
    const [funcionarios, setFuncionarios] = useState<FuncionarioComRiscos[] | null>(null);
    const [erroConsulta, setErroConsulta] = useState<string | null>(null);

    const meses = Number(form.totem_meses_antecedencia);
    const mesesValidos = form.totem_meses_antecedencia.trim() !== "" && Number.isInteger(meses) && meses >= 0 && meses <= MESES_MAXIMO;
    const somarMeses = (n: number) => {
        const base = mesesValidos ? meses : 1;
        onMudar({ totem_meses_antecedencia: String(Math.min(MESES_MAXIMO, Math.max(0, base + n))) });
    };

    const nomesRiscos = new Map((funcionarios ?? []).flatMap((f) => f.riscos).map((r) => [r.codigo, r.nome]));
    const semParecer = !form.totem_gravar_data_resultado || form.totem_exames_sem_data_resultado.length > 0;

    const consultar = async () => {
        if (somenteNumeros(cpf).length !== 11) {
            toast.error("Informe um CPF com 11 dígitos.");
            return;
        }
        setConsultando(true);
        setFuncionarios(null);
        setErroConsulta(null);
        try {
            const resposta = await fetch("/api/totem", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ acao: "riscos", cpf: somenteNumeros(cpf) }),
            });
            const corpo = await resposta.json().catch(() => ({}));
            if (!resposta.ok) throw new Error(corpo.error || `Erro ${resposta.status}`);
            if (corpo.situacao === "cpf_invalido") throw new Error("CPF inválido.");
            if (corpo.situacao === "nao_configurado") throw new Error("A integração do totem com o SOC não está configurada no servidor.");
            setFuncionarios(corpo.funcionarios || []);
        } catch (error: unknown) {
            setErroConsulta(mensagemErroConfiguracao(error));
        } finally {
            setConsultando(false);
        }
    };

    const campoLista = (lista: ListaTotem) => ({
        id: lista,
        itens: form[lista],
        digitado: digitado[lista],
        onDigitar: (valor: string) => onDigitar(lista, valor),
        onMudar: (itens: string[]) => onMudar({ [lista]: itens }),
    });

    return (
        <div className="space-y-4 bg-slate-50 p-3 dark:bg-gray-950/40 sm:p-5">
            <Secao
                icone={Stethoscope}
                titulo="Exames da ficha"
                descricao="Quando o agendado chega sem ficha do dia, o totem cria uma no SOC. No admissional entram todos os exames; nos outros tipos, os nunca feitos, os vencidos e os que estão perto de vencer."
            >
                <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-2">
                        <div>
                            <label htmlFor="totem_meses" className="text-sm font-semibold text-slate-700 dark:text-slate-200">Antecipar exames a vencer</label>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Meses além do mês atual, de 0 a {MESES_MAXIMO}.</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" aria-label="Diminuir um mês" disabled={mesesValidos && meses === 0} onClick={() => somarMeses(-1)} className="h-11 w-11 p-0">
                                <Minus className="h-4 w-4" />
                            </Button>
                            <Input
                                id="totem_meses"
                                inputMode="numeric"
                                aria-invalid={!mesesValidos}
                                aria-describedby="totem_meses_resumo"
                                value={form.totem_meses_antecedencia}
                                onChange={(e) => onMudar({ totem_meses_antecedencia: somenteNumeros(e.target.value).slice(0, 2) })}
                                className="h-11 w-16 text-center text-base font-bold"
                            />
                            <Button type="button" variant="outline" aria-label="Aumentar um mês" disabled={mesesValidos && meses === MESES_MAXIMO} onClick={() => somarMeses(1)} className="h-11 w-11 p-0">
                                <Plus className="h-4 w-4" />
                            </Button>
                            <span className="text-sm text-slate-500 dark:text-slate-400">{meses === 1 ? "mês" : "meses"}</span>
                        </div>
                        <p id="totem_meses_resumo" aria-live="polite" className={`text-sm ${mesesValidos ? "text-slate-600 dark:text-slate-300" : "text-red-600 dark:text-red-400"}`}>
                            {mesesValidos
                                ? <>Hoje entram os exames que vencem até <strong>{limiteAntecedencia(meses)}</strong>.</>
                                : `Informe um número de 0 a ${MESES_MAXIMO}.`}
                        </p>
                    </div>

                    <CampoLista
                        {...campoLista("totem_exames_padrao")}
                        rotulo="Exames que entram sempre"
                        ajuda="Mesmo em dia, desde que façam parte dos exames do funcionário."
                        vazio="Nenhum exame fixo."
                        placeholder="Nome ou código, ex.: clínico"
                    />
                </div>
            </Secao>

            <Secao
                icone={CalendarCheck}
                titulo="Data de resultado"
                descricao="Preenche no SOC a data de hoje como resultado dos exames da ficha criada."
                acao={
                    <Switch
                        aria-label="Preencher a data de resultado"
                        checked={form.totem_gravar_data_resultado}
                        onCheckedChange={(ligado) => onMudar({ totem_gravar_data_resultado: ligado })}
                        className="mt-1 data-checked:bg-blue-600"
                    />
                }
            >
                {form.totem_gravar_data_resultado && (
                    <CampoLista
                        {...campoLista("totem_exames_sem_data_resultado")}
                        rotulo="Exceções"
                        ajuda="Exames que ficam sem a data."
                        vazio="Todos os exames recebem a data."
                        placeholder="Nome ou código do exame"
                    />
                )}
                {semParecer && (
                    <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                        O SOC não aceita o parecer APTO em ficha com exame sem data. Nesses casos, o ASO fica sem parecer e a recepção recebe um alerta.
                    </p>
                )}
            </Secao>

            <Secao
                icone={ClipboardList}
                titulo="Formulário psicossocial"
                descricao="Se o funcionário tiver um destes riscos no SOC, a recepção vê um alerta no atendimento. Com a lista vazia, o totem não consulta os riscos."
            >
                <CampoLista
                    {...campoLista("totem_riscos_formulario")}
                    rotulo="Riscos que exigem o formulário"
                    ajuda="Código do risco, código do eSocial ou parte do nome. Use só o começo da palavra para pegar singular e plural."
                    vazio="Nenhum risco na lista."
                    placeholder="Ex.: psicoss"
                    nomeDoItem={(item) => nomesRiscos.get(item) ?? undefined}
                />

                <div className="space-y-3 border-t border-gray-200 pt-5 dark:border-gray-700">
                    <div>
                        <label htmlFor="cpf_riscos" className="text-sm font-semibold text-slate-700 dark:text-slate-200">Consultar riscos por CPF</label>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Veja os riscos de um funcionário no SOC e adicione à lista direto do resultado.</p>
                    </div>
                    <div className="flex gap-2 sm:max-w-md">
                        <Input
                            id="cpf_riscos"
                            placeholder="000.000.000-00"
                            inputMode="numeric"
                            autoComplete="off"
                            value={cpf}
                            onChange={(e) => setCpf(mascararCpf(e.target.value))}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                    e.preventDefault();
                                    if (!consultando) void consultar();
                                }
                            }}
                            className="h-11"
                        />
                        <Button type="button" disabled={consultando} onClick={() => void consultar()} className="h-11 bg-blue-600 text-white hover:bg-blue-700">
                            {consultando ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Search className="mr-1 h-4 w-4" />}
                            Consultar
                        </Button>
                    </div>

                    <div aria-live="polite" className="space-y-3">
                        {consultando && <p className="text-sm text-slate-500 dark:text-slate-400">Consultando o SOC…</p>}
                        {erroConsulta && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">{erroConsulta}</p>}
                        {funcionarios?.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Nenhum cadastro com esse CPF no SOC.</p>}
                        {funcionarios?.map((f) => (
                            <RiscosDoFuncionario
                                key={`${f.codigoEmpresa}-${f.codigo}`}
                                funcionario={f}
                                configurados={form.totem_riscos_formulario}
                                onMudar={(riscos) => onMudar({ totem_riscos_formulario: riscos })}
                            />
                        ))}
                    </div>
                </div>
            </Secao>
        </div>
    );
}
