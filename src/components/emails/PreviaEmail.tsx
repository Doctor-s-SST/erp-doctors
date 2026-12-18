import { cn } from "@/lib/utils"

/** Mostra o HTML do e-mail como a empresa recebe, sem scripts. Sem allow-same-origin, a imagem da assinatura não carrega. */
export function PreviaEmail({ html, className }: { html: string; className?: string }) {
    return <iframe title="Prévia do e-mail" sandbox="allow-same-origin" srcDoc={html} className={cn("w-full bg-white", className)} />
}
