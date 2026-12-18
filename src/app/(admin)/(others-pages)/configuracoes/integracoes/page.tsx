"use client";

/**
 * Configurações > Integrações: dados do web service do SOC e dos Exporta Dados
 * da unidade, usados pelas integrações automáticas.
 *
 * Segredos (chave de acesso do WS-Security e chaves dos Exporta Dados) nunca
 * voltam para o navegador: get_integracao_soc devolve só se estão definidos e os
 * 4 últimos caracteres; salvar_integracao_soc mantém o valor atual quando nada
 * novo é enviado.
 */

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plug, Plus, Save } from "lucide-react";

import { supabase } from "@/lib/supabase";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mensagemErroConfiguracao } from "../utils";
import { CampoSegredo, envioDoSegredo, segredoDoBanco, segredoPreenchido, type Segredo } from "./CampoSegredo";
import { erroNosParametros, EXPORTA_DADOS_PADRAO, MODULOS, OUTROS_WEBSERVICES, PADRAO_POR_IDENTIFICADOR, PARAMETROS, type Preenchimento } from "./catalogo";
import { LinhaExportaDadosForm, linhaVazia, ROTULO, type LinhaExportaDados } from "./LinhaExportaDados";
import { formatarDataHora, Sincronizacoes, type Sincronizacao } from "./Sincronizacoes";
import { SituacaoModulos } from "./SituacaoModulos";

// ---------------------------------------------------------------- tipos

interface ConfigSalva {
    empresa_principal: string | null;
    codigo_responsavel: string | null;
    codigo_usuario: string | null;
    ws_username: string | null;
    ws_url: string | null;
    ws_urls: Record<string, string> | null;
    ws_senha_definida: boolean;
    ws_senha_final: string | null;
    codigo_usuario_agenda: string | null;
    codigo_medico_ficha: string | null;
    parametros?: Record<string, string> | null;
    updated_at: string | null;
}

interface ExportaDadosSalvo {
    id: string;
    identificador: string;
    nome: string;
    codigo: string | null;
    chave_definida: boolean;
    chave_final: string | null;
    ativo: boolean;
    observacao: string | null;
}

const DICA = "mt-1 text-[10px] text-slate-400";

// ---------------------------------------------------------------- página

export default function IntegracoesPage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [empresaPrincipal, setEmpresaPrincipal] = useState("");
    const [codigoResponsavel, setCodigoResponsavel] = useState("");
    const [codigoUsuario, setCodigoUsuario] = useState("");
    const [wsUsername, setWsUsername] = useState("");
    const [wsSenha, setWsSenha] = useState<Segredo>(segredoDoBanco(false, null));
    const [wsUrl, setWsUrl] = useState("");
    const [wsUrls, setWsUrls] = useState<Record<string, string>>({});
    const [parametros, setParametros] = useState<Record<string, string>>({});
    const [codigoAgenda, setCodigoAgenda] = useState("");
    const [codigoMedico, setCodigoMedico] = useState("");
    const [atualizadoEm, setAtualizadoEm] = useState<string | null>(null);

    const [linhas, setLinhas] = useState<LinhaExportaDados[]>([]);
    const [removidos, setRemovidos] = useState<string[]>([]);
    const [sincronizacoes, setSincronizacoes] = useState<Sincronizacao[] | null>(null);

    async function carregar() {
        try {
            const { data, error } = await supabase.rpc("get_integracao_soc");
            if (error) throw error;

            const config = (data?.config ?? null) as ConfigSalva | null;
            setEmpresaPrincipal(config?.empresa_principal ?? "");
            setCodigoResponsavel(config?.codigo_responsavel ?? "");
            setCodigoUsuario(config?.codigo_usuario ?? "");
            setWsUsername(config?.ws_username ?? "");
            setWsSenha(segredoDoBanco(!!config?.ws_senha_definida, config?.ws_senha_final ?? null));
            setWsUrl(config?.ws_url ?? "");
            setWsUrls(config?.ws_urls ?? {});
            setParametros(config?.parametros ?? {});
            setCodigoAgenda(config?.codigo_usuario_agenda ?? "");
            setCodigoMedico(config?.codigo_medico_ficha ?? "");
            setAtualizadoEm(config?.updated_at ?? null);

            const salvos = (data?.exporta_dados ?? []) as ExportaDadosSalvo[];
            const porIdentificador = new Map(salvos.map((e) => [e.identificador, e]));
            const deSalvo = (e: ExportaDadosSalvo): LinhaExportaDados => ({
                chaveLinha: e.id,
                identificador: e.identificador,
                nome: e.nome,
                codigo: e.codigo ?? "",
                chave: segredoDoBanco(e.chave_definida, e.chave_final),
                ativo: e.ativo,
                observacao: e.observacao ?? "",
                salvo: true,
            });

            // Usados pelo sistema primeiro (mesmo os ainda não salvos), depois os demais.
            setLinhas([
                ...EXPORTA_DADOS_PADRAO.map((p) => {
                    const salvo = porIdentificador.get(p.identificador);
                    return salvo ? deSalvo(salvo) : linhaVazia(p.identificador);
                }),
                ...salvos.filter((e) => !PADRAO_POR_IDENTIFICADOR.has(e.identificador)).map(deSalvo),
            ]);
            setRemovidos([]);

            // Histórico existe depois da migração dos agendamentos.
            const { data: historico, error: erroHistorico } = await supabase
                .from("agendamentos_sincronizacoes")
                .select("id, created_at, situacao, quantidade, resultado, erros, erro")
                .order("created_at", { ascending: false })
                .limit(10);
            setSincronizacoes(erroHistorico ? null : ((historico || []) as Sincronizacao[]));
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        queueMicrotask(() => void carregar());
    }, []);

    function alterarLinha(chaveLinha: string, alteracao: Partial<LinhaExportaDados>) {
        setLinhas((atual) => atual.map((l) => (l.chaveLinha === chaveLinha ? { ...l, ...alteracao } : l)));
    }

    function removerLinha(linha: LinhaExportaDados) {
        if (linha.salvo && !confirm(`Excluir o Exporta Dados "${linha.nome}"? As integrações que usam "${linha.identificador}" deixam de funcionar.`)) return;
        setLinhas((atual) => atual.filter((l) => l.chaveLinha !== linha.chaveLinha));
        if (linha.salvo) setRemovidos((atual) => [...atual, linha.identificador]);
    }

    async function salvar() {
        // Padrão sem nada preenchido e ainda não salvo não é gravado; extras vazios são ignorados.
        const enviar = linhas.filter((l) => {
            if (l.salvo) return true;
            const preenchida = !!(l.codigo.trim() || l.chave.novo.trim());
            return PADRAO_POR_IDENTIFICADOR.has(l.identificador) ? preenchida : preenchida || !!l.nome.trim() || !!l.identificador.trim();
        });

        const identificadores = new Set<string>();
        for (const l of enviar) {
            const id = l.identificador.trim().toLowerCase();
            const nome = PADRAO_POR_IDENTIFICADOR.get(id)?.nome ?? l.nome.trim();
            if (!/^[a-z0-9_]{2,60}$/.test(id)) {
                toast.error(`Identificador inválido: "${l.identificador || "(vazio)"}". Use letras minúsculas, números e _.`);
                return;
            }
            if (!nome) {
                toast.error(`Informe o nome do Exporta Dados "${id}".`);
                return;
            }
            if (identificadores.has(id)) {
                toast.error(`Identificador repetido: "${id}".`);
                return;
            }
            identificadores.add(id);
        }

        const erroParametro = erroNosParametros(parametros);
        if (erroParametro) {
            toast.error(erroParametro);
            return;
        }

        setSaving(true);
        try {
            const senha = envioDoSegredo(wsSenha);
            const { error } = await supabase.rpc("salvar_integracao_soc", {
                p_config: {
                    empresa_principal: empresaPrincipal,
                    codigo_responsavel: codigoResponsavel,
                    codigo_usuario: codigoUsuario,
                    ws_username: wsUsername,
                    ws_senha: senha.valor,
                    limpar_ws_senha: senha.limpar,
                    ws_url: wsUrl,
                    ws_urls: wsUrls,
                    codigo_usuario_agenda: codigoAgenda,
                    codigo_medico_ficha: codigoMedico,
                    parametros,
                },
                p_exporta_dados: enviar.map((l) => {
                    const id = l.identificador.trim().toLowerCase();
                    const chave = envioDoSegredo(l.chave);
                    return {
                        identificador: id,
                        nome: PADRAO_POR_IDENTIFICADOR.get(id)?.nome ?? l.nome.trim(),
                        codigo: l.codigo.trim(),
                        chave: chave.valor,
                        limpar_chave: chave.limpar,
                        ativo: l.ativo,
                        observacao: l.observacao.trim(),
                    };
                }),
                p_remover: removidos,
            });
            if (error) throw error;

            toast.success("Integrações salvas!");
            await carregar();
        } catch (error: unknown) {
            toast.error(mensagemErroConfiguracao(error));
        } finally {
            setSaving(false);
        }
    }

    const preenchimento: Preenchimento = {
        campos: {
            empresaPrincipal: !!empresaPrincipal.trim(),
            codigoResponsavel: !!codigoResponsavel.trim(),
            codigoUsuario: !!codigoUsuario.trim(),
            wsUsername: !!wsUsername.trim(),
            wsSenha: segredoPreenchido(wsSenha),
            wsUrl: !!wsUrl.trim(),
            codigoAgenda: !!codigoAgenda.trim(),
        },
        exportaDados: new Set(linhas.filter((l) => l.ativo && l.codigo.trim() && segredoPreenchido(l.chave)).map((l) => l.identificador)),
        webServices: new Set(OUTROS_WEBSERVICES.map((w) => w.identificador).filter((id) => wsUrls[id]?.trim())),
        parametros: new Set(PARAMETROS.map((p) => p.chave).filter((chave) => parametros[chave]?.trim())),
    };

    const grupos = [
        ...MODULOS.map((m) => ({
            id: m.id as string,
            nome: m.nome,
            descricao: m.descricao,
            linhas: linhas.filter((l) => PADRAO_POR_IDENTIFICADOR.get(l.identificador)?.modulos[0] === m.id),
        })),
        { id: "outros", nome: "Outros", descricao: "Cadastrados por esta unidade; nenhum módulo do sistema usa.", linhas: linhas.filter((l) => !PADRAO_POR_IDENTIFICADOR.has(l.identificador)) },
    ];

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
                <div className="bg-gray-900 rounded-2xl shadow-2xl p-2 flex flex-col md:flex-row justify-between items-center gap-4 border border-gray-600">
                    <div className="flex items-center gap-4">
                        <div className="bg-emerald-500/20 p-3 rounded-xl">
                            <Plug className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div className="space-y-1">
                            <h1 className="text-xl md:text-2xl font-black text-white tracking-tight uppercase">Integrações</h1>
                            <p className="text-gray-400 text-[11px] font-bold tracking-[0.2em] uppercase">SOC · web service e exporta dados</p>
                        </div>
                    </div>
                    <Button
                        onClick={salvar}
                        disabled={saving}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white h-10 px-5 text-xs font-black uppercase tracking-widest"
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Salvar
                    </Button>
                </div>

                <SituacaoModulos preenchimento={preenchimento} />

                {/* WEB SERVICE */}
                <Card className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
                    <CardContent className="space-y-5 p-4 sm:p-6">
                        <div>
                            <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Web service do SOC</h2>
                            <p className="text-[11px] text-slate-500">
                                Chaves ficam só no banco e não podem ser vistas depois de salvas: aparecem apenas os 4 últimos caracteres.
                                {atualizadoEm && <> Atualizado em {formatarDataHora(atualizadoEm)}.</>}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className={ROTULO}>Empresa principal</label>
                                <Input value={empresaPrincipal} onChange={(e) => setEmpresaPrincipal(e.target.value)} placeholder="código da empresa principal" className="h-11" />
                            </div>
                            <div>
                                <label className={ROTULO}>Código do responsável</label>
                                <Input value={codigoResponsavel} onChange={(e) => setCodigoResponsavel(e.target.value)} placeholder="codigoResponsavel" className="h-11" />
                                <p className={DICA}>Responsável da empresa principal no SOC.</p>
                            </div>
                            <div>
                                <label className={ROTULO}>Código do usuário</label>
                                <Input value={codigoUsuario} onChange={(e) => setCodigoUsuario(e.target.value)} placeholder="codigoUsuario" className="h-11" />
                                <p className={DICA}>Usuário do web service na conta do SOC.</p>
                            </div>
                        </div>

                        <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
                            <p className="mb-3 text-[10px] font-black uppercase tracking-widest text-slate-500">Autenticação do web service</p>
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div>
                                    <label className={ROTULO}>Username</label>
                                    <Input value={wsUsername} onChange={(e) => setWsUsername(e.target.value)} placeholder="username da integração" className="h-11" />
                                </div>
                                <div>
                                    <label className={ROTULO}>Chave de acesso</label>
                                    <CampoSegredo valor={wsSenha} onChange={setWsSenha} placeholder="chave de acesso do username" />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                            <div>
                                <label className={ROTULO}>Código do usuário Agenda</label>
                                <Input value={codigoAgenda} onChange={(e) => setCodigoAgenda(e.target.value)} placeholder="agenda da unidade" className="h-11" />
                                <p className={DICA}>Usado na sincronização de agendamentos. Vazio = não sincroniza.</p>
                            </div>
                            <div>
                                <label className={ROTULO}>Código do médico da ficha</label>
                                <Input value={codigoMedico} onChange={(e) => setCodigoMedico(e.target.value)} placeholder="código SOC do médico" className="h-11" />
                                <p className={DICA}>Médico das fichas criadas pelo totem (Pedido de Exames). Vazio = sem médico.</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* EXPORTA DADOS */}
                <Card className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
                    <CardContent className="space-y-4 p-4 sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Exporta Dados</h2>
                                <p className="text-[11px] text-slate-500">
                                    Código e chave de cada Exporta Dados (tela 733 do SOC). As integrações localizam cada um pelo identificador.
                                </p>
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setLinhas((atual) => [...atual, linhaVazia()])}
                                className="h-9 text-[10px] font-bold uppercase tracking-widest"
                            >
                                <Plus className="w-3.5 h-3.5" /> Exporta Dados
                            </Button>
                        </div>

                        <div className="lg:max-w-2xl">
                            <label className={ROTULO}>URL do web service Exporta Dados</label>
                            <Input value={wsUrl} onChange={(e) => setWsUrl(e.target.value)} placeholder="endereço do ExportaDadosWs" className="h-11" />
                            <p className={DICA}>Endereço usado em todas as chamadas de Exporta Dados abaixo.</p>
                        </div>

                        {grupos.map((g) => g.linhas.length > 0 && (
                            <section key={g.id} className="space-y-3">
                                <div className="border-b border-gray-200 pb-1 dark:border-gray-700">
                                    <h3 className="text-xs font-black uppercase text-slate-700 dark:text-slate-200">{g.nome}</h3>
                                    <p className="text-[11px] text-slate-500">{g.descricao}</p>
                                </div>
                                {g.linhas.map((l) => (
                                    <LinhaExportaDadosForm
                                        key={l.chaveLinha}
                                        linha={l}
                                        onAlterar={(alteracao) => alterarLinha(l.chaveLinha, alteracao)}
                                        onRemover={() => removerLinha(l)}
                                    />
                                ))}
                            </section>
                        ))}
                    </CardContent>
                </Card>

                {/* CÓDIGOS E E-MAILS POR MÓDULO */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    {MODULOS.map((m) => ({ ...m, campos: PARAMETROS.filter((p) => p.modulo === m.id) })).filter((m) => m.campos.length > 0).map((m) => (
                        <Card key={m.id} className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
                            <CardContent className="space-y-4 p-4 sm:p-6">
                                <div>
                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">{m.nome}: códigos e e-mails</h2>
                                    <p className="text-[11px] text-slate-500">{m.descricao}</p>
                                </div>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    {m.campos.map((p) => (
                                        <div key={p.chave}>
                                            <label htmlFor={p.chave} className={ROTULO}>{p.nome}</label>
                                            <Input
                                                id={p.chave}
                                                value={parametros[p.chave] ?? ""}
                                                onChange={(e) => setParametros((atual) => ({ ...atual, [p.chave]: e.target.value }))}
                                                placeholder={p.placeholder}
                                                className="h-11"
                                            />
                                            <p className={DICA}>{p.dica}</p>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                {/* OUTROS WEB SERVICES */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                    {OUTROS_WEBSERVICES.map((ws) => (
                        <Card key={ws.identificador} className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
                            <CardContent className="space-y-3 p-4 sm:p-6">
                                <div>
                                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">{ws.nome}</h2>
                                    <p className="text-[11px] text-slate-500">{ws.descricao}</p>
                                </div>
                                <div>
                                    <label className={ROTULO}>URL do WSDL</label>
                                    <Input
                                        value={wsUrls[ws.identificador] ?? ""}
                                        onChange={(e) => setWsUrls((atual) => ({ ...atual, [ws.identificador]: e.target.value }))}
                                        placeholder={ws.placeholder}
                                        className="h-11"
                                    />
                                    <p className={DICA}>Autenticação: username e chave de acesso do card Web service do SOC.</p>
                                </div>
                            </CardContent>
                        </Card>
                    ))}
                </div>

                <Sincronizacoes sincronizacoes={sincronizacoes} onAtualizar={() => void carregar()} />
            </div>
        </div>
    );
}
