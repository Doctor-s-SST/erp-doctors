"use client";

import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { CampoSegredo, segredoDoBanco, type Segredo } from "./CampoSegredo";
import { MODULOS, PADRAO_POR_IDENTIFICADOR } from "./catalogo";

export const ROTULO = "text-[10px] font-black uppercase text-slate-500";

export interface LinhaExportaDados {
    chaveLinha: string;
    identificador: string;
    nome: string;
    codigo: string;
    chave: Segredo;
    ativo: boolean;
    observacao: string;
    salvo: boolean;
}

export function linhaVazia(identificador = ""): LinhaExportaDados {
    return {
        chaveLinha: `${identificador || "novo"}-${Math.random().toString(36).slice(2)}`,
        identificador,
        nome: "",
        codigo: "",
        chave: segredoDoBanco(false, null),
        ativo: true,
        observacao: "",
        salvo: false,
    };
}

export function LinhaExportaDadosForm({ linha: l, onAlterar, onRemover }: {
    linha: LinhaExportaDados;
    onAlterar: (alteracao: Partial<LinhaExportaDados>) => void;
    onRemover: () => void;
}) {
    const padrao = PADRAO_POR_IDENTIFICADOR.get(l.identificador);
    const tambem = padrao ? MODULOS.filter((m) => padrao.modulos.slice(1).includes(m.id)).map((m) => m.nome) : [];
    return (
        <div className="rounded-xl border border-gray-200 p-3 dark:border-gray-700">
            {padrao ? (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">{padrao.nome}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800">{padrao.identificador}</span>
                    {tambem.length > 0 && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                            Também em: {tambem.join(", ")}
                        </span>
                    )}
                    <span className="text-[10px] text-slate-500">{padrao.uso}</span>
                </div>
            ) : (
                <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                        <label className={ROTULO}>Nome</label>
                        <Input value={l.nome} onChange={(e) => onAlterar({ nome: e.target.value })} placeholder="nome do Exporta Dados" className="h-10" />
                    </div>
                    <div>
                        <label className={ROTULO}>Identificador</label>
                        <Input
                            value={l.identificador}
                            disabled={l.salvo}
                            onChange={(e) => onAlterar({ identificador: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_") })}
                            placeholder="letras minúsculas, números e _"
                            className="h-10 font-mono text-xs"
                        />
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-[0.8fr_1.4fr_auto]">
                <div>
                    <label className={ROTULO}>Código</label>
                    <Input value={l.codigo} onChange={(e) => onAlterar({ codigo: e.target.value })} placeholder="código do Exporta Dados" className="h-10" />
                </div>
                <div>
                    <label className={ROTULO}>Chave</label>
                    <CampoSegredo
                        valor={l.chave}
                        onChange={(chave) => onAlterar({ chave })}
                        placeholder="chave do Exporta Dados"
                        altura="h-10"
                    />
                </div>
                <div className="flex items-end gap-3 pb-1">
                    <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-500">
                        <Switch checked={l.ativo} onCheckedChange={(v) => onAlterar({ ativo: v })} />
                        Ativo
                    </label>
                    {!padrao && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onRemover}
                            aria-label="Excluir Exporta Dados"
                            className="h-8 w-8 text-slate-400 hover:text-red-600"
                        >
                            <Trash2 className="w-4 h-4" />
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
