"use client";

import { KeyRound, Pencil, RotateCcw, Trash2, X } from "lucide-react";

import { Input } from "@/components/ui/input";

/** Estado de um campo secreto na tela. */
export interface Segredo {
    /** Já existe valor salvo no banco. */
    salvo: boolean;
    /** Últimos 4 caracteres do valor salvo. */
    final: string | null;
    /** Valor novo digitado (só enviado quando editando). */
    novo: string;
    editando: boolean;
    remover: boolean;
}

export function segredoDoBanco(definido: boolean, final: string | null): Segredo {
    return { salvo: definido, final, novo: "", editando: !definido, remover: false };
}

/** Há valor salvo (e mantido) ou valor novo digitado. */
export function segredoPreenchido(s: Segredo): boolean {
    return !s.remover && (s.salvo || !!s.novo.trim());
}

/** O que mandar ao salvar: valor novo, pedido de remoção ou nada (mantém). */
export function envioDoSegredo(s: Segredo): { valor: string | null; limpar: boolean } {
    if (s.remover) return { valor: null, limpar: true };
    if (s.editando && s.novo.trim()) return { valor: s.novo.trim(), limpar: false };
    return { valor: null, limpar: false };
}

/**
 * Campo de senha/chave: salvo aparece como "•••• 1a2b" com Alterar e Remover;
 * ao alterar, abre o campo vazio (Cancelar volta ao salvo).
 */
export function CampoSegredo({
    valor,
    onChange,
    placeholder,
    altura = "h-11",
}: {
    valor: Segredo;
    onChange: (s: Segredo) => void;
    placeholder: string;
    altura?: string;
}) {
    if (valor.salvo && valor.remover) {
        return (
            <div className={`flex ${altura} items-center justify-between gap-2 rounded-md border border-dashed border-red-300 bg-red-50 px-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300`}>
                <span>Será removida ao salvar</span>
                <button
                    type="button"
                    onClick={() => onChange({ ...valor, remover: false })}
                    className="flex items-center gap-1 font-bold hover:underline"
                >
                    <RotateCcw className="h-3 w-3" /> Desfazer
                </button>
            </div>
        );
    }

    if (valor.salvo && !valor.editando) {
        return (
            <div className={`flex ${altura} items-center justify-between gap-2 rounded-md border border-gray-200 bg-gray-50 px-3 dark:border-gray-700 dark:bg-gray-800/60`}>
                <span className="flex min-w-0 items-center gap-2">
                    <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="font-mono text-sm tracking-widest text-slate-700 dark:text-slate-200">••••{valor.final ?? ""}</span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                        Salva
                    </span>
                </span>
                <span className="flex shrink-0 items-center gap-1">
                    <button
                        type="button"
                        onClick={() => onChange({ ...valor, editando: true, novo: "" })}
                        title="Alterar"
                        className="flex items-center gap-1 rounded px-1.5 py-1 text-[10px] font-bold uppercase text-slate-600 hover:bg-gray-200 dark:text-slate-300 dark:hover:bg-gray-700"
                    >
                        <Pencil className="h-3 w-3" /> Alterar
                    </button>
                    <button
                        type="button"
                        onClick={() => onChange({ ...valor, remover: true })}
                        title="Remover"
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </span>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-1">
            <Input
                type="password"
                autoComplete="new-password"
                value={valor.novo}
                autoFocus={valor.salvo}
                onChange={(e) => onChange({ ...valor, novo: e.target.value })}
                placeholder={valor.salvo ? "nova chave" : placeholder}
                className={altura}
            />
            {valor.salvo && (
                <button
                    type="button"
                    onClick={() => onChange({ ...valor, editando: false, novo: "" })}
                    title="Cancelar e manter a salva"
                    className="rounded p-2 text-slate-400 hover:bg-gray-100 hover:text-slate-700 dark:hover:bg-gray-800"
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    );
}
