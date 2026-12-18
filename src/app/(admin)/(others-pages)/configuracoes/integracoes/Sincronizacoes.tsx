"use client";

import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export interface Sincronizacao {
    id: string;
    created_at: string;
    situacao: string | null;
    quantidade: number | null;
    resultado: { gravados?: number; removidos?: number; dias_com_vagas?: number; erro_vagas?: string } | null;
    erros: unknown[] | null;
    erro: string | null;
}

export function formatarDataHora(iso: string) {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/** Últimas execuções do fluxo sincronizar_agendamentos_soc; null = tabela ainda não existe. */
export function Sincronizacoes({ sincronizacoes, onAtualizar }: { sincronizacoes: Sincronizacao[] | null; onAtualizar: () => void }) {
    return (
        <Card className="border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 shadow-sm">
            <CardContent className="space-y-3 p-4 sm:p-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h2 className="text-[11px] font-black uppercase tracking-widest text-slate-500">Sincronização de agendamentos</h2>
                        <p className="text-[11px] text-slate-500">Últimas execuções (a cada 30 minutos, das 7h às 17h30, de segunda a sábado).</p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={onAtualizar} aria-label="Atualizar" className="h-8 w-8">
                        <RefreshCw className="w-4 h-4" />
                    </Button>
                </div>

                {sincronizacoes === null ? (
                    <p className="text-xs text-slate-400">Disponível depois da migração dos agendamentos.</p>
                ) : sincronizacoes.length === 0 ? (
                    <p className="text-xs text-slate-400">Nenhuma execução ainda.</p>
                ) : (
                    <ul className="divide-y divide-gray-100 text-xs dark:divide-gray-800">
                        {sincronizacoes.map((s) => {
                            const ok = s.situacao === "ok";
                            const qtdErros = Array.isArray(s.erros) ? s.erros.length : 0;
                            const avisoVagas = (Array.isArray(s.erros) ? s.erros : []).find(
                                (e) => (e as { etapa?: string } | null)?.etapa === "Horários livres da agenda"
                            ) as { erro?: string } | undefined;
                            const erroVagas = s.resultado?.erro_vagas ?? avisoVagas?.erro;
                            return (
                                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                                    {ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-red-500" />}
                                    <span className="font-bold">{formatarDataHora(s.created_at)}</span>
                                    <span className="text-slate-500">
                                        {ok
                                            ? `${s.quantidade ?? 0} agendado(s) · ${s.resultado?.gravados ?? 0} gravado(s) · ${s.resultado?.removidos ?? 0} removido(s) do SOC${s.resultado?.dias_com_vagas ? ` · vagas de ${s.resultado.dias_com_vagas} dia(s)` : ""}`
                                            : s.situacao === "falha_consulta"
                                                ? "Falha ao consultar o SOC; nada gravado"
                                                : `Erro ao gravar: ${s.erro ?? ""}`}
                                    </span>
                                    {qtdErros > 0 && <span className="text-amber-600">{qtdErros} aviso(s) na consulta</span>}
                                    {ok && erroVagas && <span className="text-amber-600">Horários livres: {erroVagas}</span>}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </CardContent>
        </Card>
    );
}
