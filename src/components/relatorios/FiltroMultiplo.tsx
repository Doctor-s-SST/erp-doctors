"use client"

import { useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { normalizarBusca } from "@/lib/agendamentos"
import type { OpcaoFiltro } from "@/lib/opcoes-filtro"

/**
 * Lista com busca e várias escolhas; nada marcado = todos. `valor` pode ter itens
 * fora de `opcoes` (escondidos por outro filtro): não contam, mas continuam marcados.
 */
export function FiltroMultiplo({ rotulo, todos, opcoes, valor, onChange }: {
    rotulo: string
    todos: string
    opcoes: OpcaoFiltro[]
    valor: string[]
    onChange: (valor: string[]) => void
}) {
    const [busca, setBusca] = useState("")
    const visiveis = useMemo(() => {
        const termo = normalizarBusca(busca)
        return termo ? opcoes.filter((o) => normalizarBusca(o.rotulo).includes(termo) || o.valor === termo) : opcoes
    }, [opcoes, busca])

    const marcadas = opcoes.filter((o) => valor.includes(o.valor))
    const texto = valor.length === 0 ? todos : marcadas.length === 1 ? marcadas[0].rotulo : `${marcadas.length} selecionados`

    const visiveisMarcadas = visiveis.filter((o) => valor.includes(o.valor)).length
    const tudoMarcado = visiveis.length > 0 && visiveisMarcadas === visiveis.length
    function marcarVisiveis(marcar: boolean) {
        const outras = valor.filter((v) => !visiveis.some((o) => o.valor === v))
        onChange(marcar ? [...outras, ...visiveis.map((o) => o.valor)] : outras)
    }

    return (
        <div className="min-w-0 space-y-1">
            <p className="text-[10px] font-black uppercase leading-normal text-gray-400">{rotulo}</p>
            <Popover>
                <PopoverTrigger asChild>
                    <button type="button" aria-label={`${rotulo}: ${texto}`} className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-background p-2 text-left text-sm">
                        <span className="truncate">{texto}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
                    </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-2 p-2">
                    {opcoes.length > 8 && (
                        <input
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Buscar..."
                            aria-label={`Buscar em ${rotulo}`}
                            className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
                        />
                    )}
                    {visiveis.length > 1 && (
                        <label className="flex cursor-pointer items-center gap-2 border-b border-border px-2 pb-2 pt-1 text-xs font-semibold">
                            <input
                                type="checkbox"
                                checked={tudoMarcado}
                                ref={(el) => { if (el) el.indeterminate = visiveisMarcadas > 0 && !tudoMarcado }}
                                onChange={(e) => marcarVisiveis(e.target.checked)}
                            />
                            Selecionar {todos.toLowerCase()} ({visiveis.length})
                        </label>
                    )}
                    <div className="max-h-64 overflow-y-auto">
                        {visiveis.length === 0 && <p className="p-2 text-xs text-gray-500">Nenhuma opção encontrada.</p>}
                        {visiveis.map((o) => (
                            <label key={o.valor} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs hover:bg-gray-100 dark:hover:bg-gray-800">
                                <input
                                    type="checkbox"
                                    checked={valor.includes(o.valor)}
                                    onChange={(e) => onChange(e.target.checked ? [...valor, o.valor] : valor.filter((v) => v !== o.valor))}
                                />
                                <span className="truncate" title={o.rotulo}>{o.rotulo}</span>
                            </label>
                        ))}
                    </div>
                    {valor.length > 0 && (
                        <Button variant="ghost" size="sm" onClick={() => onChange([])} className="w-full text-xs">Limpar seleção</Button>
                    )}
                </PopoverContent>
            </Popover>
        </div>
    )
}
