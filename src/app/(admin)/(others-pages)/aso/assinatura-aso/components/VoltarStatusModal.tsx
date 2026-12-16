"use client"

import { Loader2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Pacientes } from "../types";

interface VoltarStatusModalProps {
    pacientes: Pacientes[];
    enviando: boolean;
    onClose: () => void;
    onConfirm: () => void;
}

/** Confirma a volta de ASOs assinados ou com pendência para a fila Assinar. */
export function VoltarStatusModal({ pacientes, enviando, onClose, onConfirm }: VoltarStatusModalProps) {
    const temPendencia = pacientes.some((paciente) => paciente.acao === "PENDENCIA");

    return (
        <Dialog open={pacientes.length > 0} onOpenChange={(isOpen) => !enviando && !isOpen && onClose()}>
            <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-md">
                <DialogHeader>
                    <div className="flex items-center gap-3">
                        <div className="rounded-lg bg-amber-500/10 p-2 text-amber-600">
                            <Undo2 className="h-5 w-5" />
                        </div>
                        <DialogTitle>Voltar para Assinar</DialogTitle>
                    </div>
                    <DialogDescription>
                        {pacientes.length > 1 ? "Os ASOs abaixo voltam" : "O ASO abaixo volta"} para a fila Assinar,
                        e o especialista precisa analisar de novo. A observação no SOC volta a ser &quot;ASO montado&quot;.
                        {temPendencia && " A justificativa da pendência será apagada."}
                    </DialogDescription>
                </DialogHeader>

                <ul className="max-h-[45vh] space-y-2 overflow-y-auto pr-2">
                    {pacientes.map((paciente) => (
                        <li key={paciente.id} className="rounded-lg border p-3">
                            <p className="text-sm font-bold">{paciente.nome_paciente}</p>
                            <p className="text-xs text-muted-foreground">
                                Ficha {paciente.sequencial_ficha} · {paciente.acao === "PENDENCIA" ? "Pendência" : "Assinado"}
                            </p>
                            {paciente.acao === "PENDENCIA" && paciente.observacao && (
                                <p className="mt-1 text-xs italic text-muted-foreground">{paciente.observacao}</p>
                            )}
                        </li>
                    ))}
                </ul>

                <DialogFooter>
                    <Button type="button" variant="outline" disabled={enviando} onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="button" disabled={enviando} onClick={onConfirm} className="bg-amber-600 text-white hover:bg-amber-700">
                        {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
                        Voltar para Assinar
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
