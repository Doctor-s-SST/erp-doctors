/* eslint-disable @next/next/no-img-element */
"use client";

/**
 * Totem de autoatendimento (perfil "totem"). O funcionário digita o CPF e o
 * atendimento é registrado com o nome: o painel chama pelo nome, sem senha.
 * Toda a regra roda no servidor (/api/totem); a tela só recebe o primeiro nome.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarCheck2, CheckCircle2, Delete, IdCard, Info, Loader2, MonitorSpeaker } from "lucide-react";

import type { RespostaConfirmacao, RespostaConsulta } from "@/lib/totem";

/** Sem toque por este tempo, volta ao início. */
const TEMPO_INATIVIDADE_S = 45;
/** Tela de resultado some sozinha depois deste tempo. */
const TEMPO_RESULTADO_S = 20;

type Consulta = Extract<RespostaConsulta, { situacao: "agendado" | "encaixe" }>;
type Resultado = Exclude<RespostaConfirmacao, { situacao: "cpf_invalido" }>;

type Etapa =
    | { tipo: "cpf" }
    | { tipo: "carregando"; texto: string }
    | { tipo: "confirmar"; consulta: Consulta }
    | { tipo: "resultado"; resultado: Resultado }
    | { tipo: "erro"; texto: string };

function formatarCpfDigitado(d: string): string {
    return d
        .replace(/^(\d{3})(\d)/, "$1.$2")
        .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
        .replace(/\.(\d{3})(\d)/, ".$1-$2");
}

async function chamarTotem<T>(corpo: Record<string, unknown>): Promise<T> {
    const resposta = await fetch("/api/totem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
    });
    if (!resposta.ok) throw new Error(String(resposta.status));
    return resposta.json();
}

export default function TotemPage() {
    const [cpf, setCpf] = useState("");
    const [etapa, setEtapa] = useState<Etapa>({ tipo: "cpf" });
    const [restante, setRestante] = useState(TEMPO_INATIVIDADE_S);
    const enviandoRef = useRef(false);

    const tempoDaEtapa = etapa.tipo === "resultado" ? TEMPO_RESULTADO_S : TEMPO_INATIVIDADE_S;

    const reiniciar = useCallback(() => {
        enviandoRef.current = false;
        setCpf("");
        setEtapa({ tipo: "cpf" });
        setRestante(TEMPO_INATIVIDADE_S);
    }, []);

    // Contagem para voltar ao início (recomeça a cada toque e a cada etapa).
    useEffect(() => {
        queueMicrotask(() => setRestante(tempoDaEtapa));
    }, [etapa, tempoDaEtapa]);

    useEffect(() => {
        if (etapa.tipo === "carregando" || (etapa.tipo === "cpf" && cpf === "")) return;
        const timer = setInterval(() => setRestante((s) => s - 1), 1000);
        return () => clearInterval(timer);
    }, [etapa.tipo, cpf]);

    useEffect(() => {
        if (restante <= 0) queueMicrotask(reiniciar);
    }, [restante, reiniciar]);

    useEffect(() => {
        const tocar = () => setRestante(tempoDaEtapa);
        window.addEventListener("pointerdown", tocar);
        return () => window.removeEventListener("pointerdown", tocar);
    }, [tempoDaEtapa]);

    const digitar = (d: string) => setCpf((atual) => (atual.length < 11 ? atual + d : atual));
    const apagar = () => setCpf((atual) => atual.slice(0, -1));

    const consultar = async () => {
        if (cpf.length !== 11 || enviandoRef.current) return;
        enviandoRef.current = true;
        setEtapa({ tipo: "carregando", texto: "Procurando seu agendamento" });
        try {
            const consulta = await chamarTotem<RespostaConsulta>({ acao: "consultar", cpf });
            if (consulta.situacao === "cpf_invalido") setEtapa({ tipo: "erro", texto: "CPF inválido. Confira os números e tente de novo." });
            else if (consulta.situacao === "ja_registrado") setEtapa({ tipo: "resultado", resultado: consulta });
            else setEtapa({ tipo: "confirmar", consulta });
        } catch {
            setEtapa({ tipo: "resultado", resultado: { situacao: "balcao", primeiroNome: null, motivo: "falha_sistema" } });
        } finally {
            enviandoRef.current = false;
        }
    };

    const confirmar = async (preferencial: boolean) => {
        if (enviandoRef.current) return;
        enviandoRef.current = true;
        setEtapa({ tipo: "carregando", texto: "Registrando sua chegada" });
        try {
            const resultado = await chamarTotem<RespostaConfirmacao>({ acao: "confirmar", cpf, preferencial });
            if (resultado.situacao === "cpf_invalido") setEtapa({ tipo: "erro", texto: "CPF inválido. Confira os números e tente de novo." });
            else setEtapa({ tipo: "resultado", resultado });
        } catch {
            setEtapa({ tipo: "resultado", resultado: { situacao: "balcao", primeiroNome: null, motivo: "falha_sistema" } });
        } finally {
            enviandoRef.current = false;
        }
    };

    const mostrarContagem = etapa.tipo !== "carregando" && !(etapa.tipo === "cpf" && cpf === "");

    return (
        <main className="flex min-h-dvh flex-col bg-gradient-to-b from-sky-50 via-white to-white text-slate-800 select-none">
            <header className="flex items-center justify-between gap-4 px-6 py-5 sm:px-10">
                <img src="/images/logo/doctors-svg.svg" alt="Doctor's" className="h-12 w-auto sm:h-14 lg:h-20" />
                <div className="text-right">
                    <p className="text-sm font-semibold text-slate-500">Autoatendimento</p>
                    {mostrarContagem && (
                        <p className="text-xs text-slate-400 tabular-nums">Volta ao início em {Math.max(restante, 0)}s</p>
                    )}
                </div>
            </header>

            <section className="flex flex-1 items-center justify-center px-4 pb-8">
                <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl shadow-sky-900/5 ring-1 ring-slate-200 sm:p-10 lg:[zoom:1.35]">
                    {etapa.tipo === "cpf" && (
                        <TelaCpf cpf={cpf} onDigitar={digitar} onApagar={apagar} onLimpar={() => setCpf("")} onAvancar={consultar} />
                    )}

                    {etapa.tipo === "carregando" && (
                        <div className="flex flex-col items-center gap-5 py-16 text-center">
                            <Loader2 className="h-14 w-14 animate-spin text-sky-600" />
                            <p className="text-2xl font-semibold text-slate-700">{etapa.texto}...</p>
                            <p className="text-slate-500">Só um instante.</p>
                        </div>
                    )}

                    {etapa.tipo === "confirmar" && (
                        <TelaConfirmar consulta={etapa.consulta} onConfirmar={confirmar} onVoltar={reiniciar} />
                    )}

                    {etapa.tipo === "resultado" && <TelaResultado resultado={etapa.resultado} onConcluir={reiniciar} />}

                    {etapa.tipo === "erro" && (
                        <div className="flex flex-col items-center gap-6 py-10 text-center">
                            <Info className="h-14 w-14 text-amber-500" />
                            <p className="text-2xl font-semibold">{etapa.texto}</p>
                            <BotaoGrande onClick={reiniciar}>Tentar de novo</BotaoGrande>
                        </div>
                    )}
                </div>
            </section>

            <footer className="flex items-center justify-center gap-3 px-6 pb-6 text-center text-base text-slate-600 lg:pb-10 lg:text-xl">
                <IdCard className="h-6 w-6 shrink-0 text-sky-600" />
                Tenha em mãos um documento com foto. Ele será pedido na sala de atendimento.
            </footer>
        </main>
    );
}

function BotaoGrande({ children, onClick, variante = "primario", disabled }: {
    children: React.ReactNode;
    onClick: () => void;
    variante?: "primario" | "secundario";
    disabled?: boolean;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className={`flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl px-6 text-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${variante === "primario"
                ? "bg-sky-600 text-white shadow-lg shadow-sky-600/20 hover:bg-sky-500 active:bg-sky-700"
                : "bg-white text-slate-700 ring-2 ring-slate-200 hover:bg-slate-50 active:bg-slate-100"
                }`}
        >
            {children}
        </button>
    );
}

function TelaCpf({ cpf, onDigitar, onApagar, onLimpar, onAvancar }: {
    cpf: string;
    onDigitar: (d: string) => void;
    onApagar: () => void;
    onLimpar: () => void;
    onAvancar: () => void;
}) {
    return (
        <div className="space-y-6">
            <div className="text-center">
                <h1 className="text-3xl font-bold text-slate-900">Bem-vindo!</h1>
                <p className="mt-2 text-lg text-slate-500">Digite seu CPF para registrar sua chegada.</p>
            </div>

            <div className={`rounded-2xl bg-slate-50 whitespace-nowrap px-4 py-5 text-center text-3xl font-semibold tabular-nums tracking-wide ring-2 sm:px-6 sm:text-4xl ${cpf ? "text-slate-900 ring-sky-200" : "text-slate-300 ring-slate-100"}`}>
                {cpf ? formatarCpfDigitado(cpf) : "000.000.000-00"}
            </div>

            <div className="grid grid-cols-3 gap-3">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <Tecla key={d} onClick={() => onDigitar(d)}>{d}</Tecla>
                ))}
                <Tecla onClick={onLimpar} discreta>Limpar</Tecla>
                <Tecla onClick={() => onDigitar("0")}>0</Tecla>
                <Tecla onClick={onApagar} discreta aria-label="Apagar"><Delete className="h-7 w-7" /></Tecla>
            </div>

            <BotaoGrande onClick={onAvancar} disabled={cpf.length !== 11}>Continuar</BotaoGrande>
        </div>
    );
}

function Tecla({ children, onClick, discreta, ...resto }: {
    children: React.ReactNode;
    onClick: () => void;
    discreta?: boolean;
    "aria-label"?: string;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`flex h-18 items-center justify-center rounded-2xl transition-colors active:scale-[0.98] ${discreta
                ? "text-base font-medium text-slate-500 hover:bg-slate-100 active:bg-slate-200"
                : "bg-slate-100 text-3xl font-semibold text-slate-800 hover:bg-slate-200 active:bg-sky-100"
                }`}
            {...resto}
        >
            {children}
        </button>
    );
}

function TelaConfirmar({ consulta, onConfirmar, onVoltar }: {
    consulta: Consulta;
    onConfirmar: (preferencial: boolean) => void;
    onVoltar: () => void;
}) {
    const agendado = consulta.situacao === "agendado";
    return (
        <div className="space-y-7 text-center">
            <div className="space-y-3">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sky-100">
                    <CalendarCheck2 className="h-8 w-8 text-sky-600" />
                </div>
                <h1 className="text-3xl font-bold text-slate-900">
                    {consulta.primeiroNome ? `Olá, ${consulta.primeiroNome}!` : "Olá!"}
                </h1>
                <p className="text-lg text-slate-500">
                    {agendado
                        ? "Encontramos seu agendamento de hoje. Confirme para registrar sua chegada."
                        : "Não encontramos agendamento para hoje. Confirme para registrar sua chegada."}
                </p>
            </div>

            <div className="space-y-3">
                <BotaoGrande onClick={() => onConfirmar(false)}>
                    <CheckCircle2 className="h-6 w-6" /> Confirmar chegada
                </BotaoGrande>
                <BotaoGrande onClick={() => onConfirmar(true)} variante="secundario">
                    Atendimento preferencial
                </BotaoGrande>
                <p className="text-sm text-slate-400">Preferencial: 60 anos ou mais, gestantes, lactantes, pessoas com deficiência ou com criança de colo.</p>
            </div>

            <button type="button" onClick={onVoltar} className="inline-flex items-center gap-2 text-base font-medium text-slate-500 hover:text-slate-800">
                <ArrowLeft className="h-5 w-5" /> Não sou eu
            </button>
        </div>
    );
}

function TelaResultado({ resultado, onConcluir }: { resultado: Resultado; onConcluir: () => void }) {
    const nome = resultado.primeiroNome ? `, ${resultado.primeiroNome}` : "";
    const balcao = resultado.situacao === "balcao";

    const titulo = balcao
        ? `Dirija-se à recepção${nome}`
        : resultado.situacao === "ja_registrado"
            ? `Sua chegada já foi registrada${nome}`
            : `Tudo certo${nome}!`;

    const texto = balcao
        ? "Procure o balcão da recepção para concluir seu atendimento."
        : "Sente-se e aguarde. Você será chamado pelo seu nome no painel.";

    return (
        <div className="space-y-7 text-center">
            <div className="space-y-3">
                <div className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${balcao ? "bg-amber-100" : "bg-emerald-100"}`}>
                    {balcao
                        ? <Info className="h-10 w-10 text-amber-600" />
                        : <CheckCircle2 className="h-10 w-10 text-emerald-600" />}
                </div>
                <h1 className="text-3xl font-bold text-slate-900">{titulo}</h1>
                <p className="text-lg text-slate-500">{texto}</p>
            </div>

            {!balcao && (
                <div className="flex items-center gap-4 rounded-2xl bg-sky-50 px-5 py-4 text-left text-sky-900">
                    <MonitorSpeaker className="h-8 w-8 shrink-0 text-sky-600" />
                    <p className="text-base">Fique atento ao painel e ao chamado por voz.</p>
                </div>
            )}

            {resultado.situacao === "encaminhado" && resultado.salas.length > 0 && (
                <div className="space-y-2">
                    <p className="text-sm font-medium text-slate-400">Suas etapas de hoje</p>
                    <div className="flex flex-wrap justify-center gap-2">
                        {resultado.salas.map((sala) => (
                            <span key={sala} className="rounded-full bg-slate-100 px-4 py-1.5 text-base font-medium text-slate-700">{sala}</span>
                        ))}
                    </div>
                </div>
            )}

            <div className="flex items-center gap-4 rounded-2xl bg-amber-50 px-5 py-4 text-left text-amber-900">
                <IdCard className="h-8 w-8 shrink-0 text-amber-600" />
                <p className="text-base">Apresente um documento com foto na sala de atendimento.</p>
            </div>

            <BotaoGrande onClick={onConcluir}>Concluir</BotaoGrande>
        </div>
    );
}
