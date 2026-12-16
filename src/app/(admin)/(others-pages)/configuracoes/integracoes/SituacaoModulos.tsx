"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { MODULOS, pendenciasDoModulo, type Preenchimento } from "./catalogo";

/** O que falta preencher em cada módulo, conforme o que está na tela (salvo ou não). */
export function SituacaoModulos({ preenchimento }: { preenchimento: Preenchimento }) {
    return (
        <Card className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
            <CardContent className="space-y-4 p-4 sm:p-6">
                <div>
                    <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Situação por módulo</h2>
                    <p className="text-[11px] text-slate-500">O que falta preencher para cada parte do sistema consultar o SOC nesta unidade. Não testa a conexão.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {MODULOS.map((m) => {
                        const pendencias = pendenciasDoModulo(m.id, preenchimento);
                        const completo = pendencias.length === 0;
                        return (
                            <div key={m.id} className="rounded-xl border border-gray-300 p-3 dark:border-gray-700">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{m.nome}</p>
                                    <span className={`flex items-center gap-1 text-[10px] font-bold uppercase ${completo ? "text-emerald-600" : "text-amber-600"}`}>
                                        {completo ? <CheckCircle2 className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                                        {completo ? "Preenchido" : `Faltam ${pendencias.length}`}
                                    </span>
                                </div>
                                <p className="mt-1 text-[11px] text-slate-500">{m.descricao}</p>
                                {!completo && (
                                    <ul className="mt-2 list-inside list-disc text-[11px] text-slate-600 dark:text-slate-300">
                                        {pendencias.map((p) => <li key={p}>{p}</li>)}
                                    </ul>
                                )}
                                {m.aviso && (
                                    <p className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                                        {m.aviso}
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </CardContent>
        </Card>
    );
}
