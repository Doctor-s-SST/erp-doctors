export function formatarNomeRecepcao(nome: string): string {
    if (!nome) return "";
    return nome
        .toLowerCase()
        .split(" ")
        .map(palavra => palavra.charAt(0).toUpperCase() + palavra.slice(1))
        .join(" ");
}

export function formatarHoraRecepcao(data: string): string {
    if (!data) return "--:--";
    return new Date(data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
