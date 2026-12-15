"use client"

import { TriangleAlert } from "lucide-react"

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import type { AlertaTotem } from "@/lib/totem"

/**
 * Ícone de alerta do atendimento criado pelo totem (Chamada de Senhas): demissional,
 * sem médico, exames sem sala no Kanban ou data de resultado não gravada no SOC.
 */
export function AlertasTotem({ alertas }: { alertas: AlertaTotem[] | undefined }) {
    if (!alertas || alertas.length === 0) return null
    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger aria-label="Alertas do totem">
                    <TriangleAlert className="w-4 h-4 text-amber-500" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                    <p className="mb-1 text-[10px] font-black uppercase">Totem</p>
                    <ul className="space-y-1 text-xs">
                        {alertas.map((a) => (
                            <li key={a.tipo}>• {a.texto}</li>
                        ))}
                    </ul>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}
