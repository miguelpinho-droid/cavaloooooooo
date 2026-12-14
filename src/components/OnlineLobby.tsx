import { useEffect, useRef, useState } from "react";
import { Copy, Check, Users, Wifi, WifiOff, Loader2, Play, LogOut, Gamepad2 } from "lucide-react";
import type { NetClient, NetStatus } from "../game/net";
import type { PeerInfo, SaveData } from "../game/types";
import { cn } from "../utils/cn";

interface OnlineLobbyProps {
  net: NetClient;
  save: SaveData;
  trackName: string;
  status: NetStatus;
  statusDetail?: string;
  peers: PeerInfo[];
  onBack: () => void;
  /** Anfitrião aperta INICIAR → DriftGame publica o go e todos largam juntos. */
  onStart: () => void;
  onClick: () => void;
}

const glass = "rounded-3xl bg-[#070a14]/70 ring-1 ring-white/10 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl";

export function OnlineLobby({ net, save, trackName, status, statusDetail, peers, onBack, onStart, onClick }: OnlineLobbyProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState(() => localStorage.getItem("dk3d-name") ?? "PILOTO");
  const [copied, setCopied] = useState(false);
  const joined = net.room !== "";
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    localStorage.setItem("dk3d-name", name);
  }, [name]);

  const humans = [{ id: net.id, name: name || "VOCÊ", color: save.build.color, you: true }, ...peers.map((p) => ({ id: p.id, name: p.name, color: p.color, you: false }))];

  const create = () => {
    onClick();
    net.rememberBuild(save.build);
    // net.join dispara internamente; o room code é gerado aqui.
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 5; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
    net.join(s, name.trim().toUpperCase() || "PILOTO", true, save.build);
  };

  const joinRoom = () => {
    const c = code.toUpperCase().trim();
    if (c.length < 4) return;
    onClick();
    net.rememberBuild(save.build);
    net.join(c, name.trim().toUpperCase() || "PILOTO", false, save.build);
  };

  const leave = () => {
    onClick();
    net.leave();
    onBack();
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(net.room);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard indisponível */
    }
  };

  const statusPill = (() => {
    switch (status) {
      case "connecting":
        return { icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />, text: "CONECTANDO…", cls: "text-amber-300 ring-amber-300/40" };
      case "online":
        return { icon: <Wifi className="h-3.5 w-3.5" />, text: "ONLINE", cls: "text-emerald-300 ring-emerald-300/40" };
      case "error":
        return { icon: <WifiOff className="h-3.5 w-3.5" />, text: "ERRO", cls: "text-rose-300 ring-rose-300/40" };
      default:
        return { icon: <Wifi className="h-3.5 w-3.5" />, text: "OFFLINE", cls: "text-white/50 ring-white/20" };
    }
  })();

  return (
    <div className="relative h-full overflow-hidden bg-[#05070f]">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.12),transparent_55%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,rgba(168,85,247,0.1),transparent_55%)]" />

      <div className="nice-scroll relative z-10 mx-auto flex h-full max-w-3xl flex-col overflow-y-auto px-4 py-4 md:px-8 md:py-6">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-600 shadow-[0_8px_24px_rgba(16,185,129,0.4)]">
              <Gamepad2 className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="font-display text-base font-black tracking-[0.16em] text-white">MULTIPLAYER</div>
              <div className="text-[10px] font-bold tracking-widest text-white/40">CORRIDA ONLINE GRÁTIS</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn("flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-[10px] font-black tracking-widest ring-1 backdrop-blur", statusPill.cls)}>
              {statusPill.icon} {statusPill.text}
            </span>
            <button type="button" onClick={leave} aria-label="Sair" className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white/80 ring-1 ring-white/15 transition hover:bg-white/15">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {status === "error" && statusDetail && (
          <div className="anim-fade-in mt-4 rounded-2xl border border-rose-400/40 bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-200">
            {statusDetail}
          </div>
        )}

        {!joined ? (
          <main className="flex flex-1 flex-col justify-center gap-4 py-6">
            <div className={cn(glass, "anim-fade-up p-5 md:p-6")}>
              <div className="mb-1 text-[10px] font-black tracking-[0.3em] text-emerald-300">SEU NOME</div>
              <input
                ref={inputRef}
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 12))}
                maxLength={12}
                placeholder="PILOTO"
                className="w-full rounded-xl bg-black/40 px-4 py-3 font-display text-lg font-black tracking-widest text-white ring-1 ring-white/15 outline-none transition focus:ring-emerald-400/70"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className={cn(glass, "anim-fade-up flex flex-col p-5")} style={{ animationDelay: "0.06s" }}>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-300"><Users className="h-4 w-4" /></span>
                  <div className="font-display text-sm font-black tracking-widest text-white">CRIAR SALA</div>
                </div>
                <p className="mb-4 flex-1 text-xs font-semibold leading-relaxed text-white/50">
                  Gera um código de 5 letras. Manda pra galera e todos entram na mesma corrida.
                </p>
                <button type="button" onClick={create} disabled={status === "connecting"} className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50">
                  {status === "connecting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} CRIAR SALA
                </button>
              </div>

              <div className={cn(glass, "anim-fade-up flex flex-col p-5")} style={{ animationDelay: "0.12s" }}>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-400/15 text-sky-300"><Wifi className="h-4 w-4" /></span>
                  <div className="font-display text-sm font-black tracking-widest text-white">ENTRAR</div>
                </div>
                <p className="mb-4 flex-1 text-xs font-semibold leading-relaxed text-white/50">
                  Digite o código da sala que o anfitrião compartilhou.
                </p>
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5))}
                  onKeyDown={(e) => e.key === "Enter" && joinRoom()}
                  placeholder="EX: K7P2A"
                  maxLength={5}
                  className="mb-2 w-full rounded-xl bg-black/40 px-4 py-3 text-center font-num font-display text-xl font-black tracking-[0.3em] text-sky-300 ring-1 ring-white/15 outline-none transition focus:ring-sky-400/70"
                />
                <button type="button" onClick={joinRoom} disabled={code.length < 4 || status === "connecting"} className="btn-primary flex items-center justify-center gap-2 disabled:opacity-40">
                  ENTRAR NA SALA
                </button>
              </div>
            </div>

            <p className="text-center text-[11px] font-semibold text-white/35">
              Servidor público gratuito (MQTT) · Sem cadastro · Até 8 jogadores
            </p>
          </main>
        ) : (
          <main className="flex flex-1 flex-col gap-4 py-6">
            {/* Código da sala */}
            <div className={cn(glass, "anim-fade-up flex flex-col items-center p-6 text-center")}>
              <div className="text-[10px] font-black tracking-[0.3em] text-emerald-300">{net.host ? "SALA CRIADA — COMPARTILHE O CÓDIGO" : "VOCÊ ESTÁ NA SALA"}</div>
              <button
                type="button"
                onClick={copyCode}
                className="group mt-3 flex items-center gap-3 rounded-2xl bg-black/45 px-6 py-4 ring-1 ring-white/15 transition hover:ring-emerald-400/60"
                title="Copiar código"
              >
                <span className="font-num font-display text-4xl font-black tracking-[0.25em] text-white md:text-5xl">{net.room}</span>
                {copied ? <Check className="h-6 w-6 text-emerald-400" /> : <Copy className="h-6 w-6 text-white/40 transition group-hover:text-white/80" />}
              </button>
              <div className="mt-2 text-[11px] font-semibold text-white/40">{trackName} · {copied ? "copiado!" : "clique para copiar"}</div>
            </div>

            {/* Jogadores */}
            <div className={cn(glass, "anim-fade-up p-5")} style={{ animationDelay: "0.06s" }}>
              <div className="mb-3 flex items-center justify-between">
                <div className="text-[10px] font-black tracking-[0.3em] text-white/45">PILOTOS NA SALA</div>
                <div className="font-num text-xs font-black text-emerald-300">{humans.length}/8</div>
              </div>
              <ul className="space-y-2">
                {humans.map((h, i) => (
                  <li key={h.id} className="anim-fade-in flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2.5 ring-1 ring-white/8" style={{ animationDelay: `${i * 0.05}s` }}>
                    <span className="h-4 w-4 shrink-0 rounded-full ring-2 ring-black/40" style={{ background: h.color }} />
                    <span className="min-w-0 flex-1 truncate font-display text-sm font-black tracking-wider text-white">{h.name}</span>
                    {h.you && <span className="rounded bg-emerald-400/20 px-2 py-0.5 text-[9px] font-black tracking-widest text-emerald-300">VOCÊ</span>}
                    {!h.you && i === 0 && net.host && <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[9px] font-black tracking-widest text-amber-300">ANFITRIÃO</span>}
                    {!h.you && <span className="text-[9px] font-black tracking-widest text-white/35">PILOTO</span>}
                  </li>
                ))}
                {humans.length === 1 && (
                  <li className="rounded-xl border border-dashed border-white/15 px-3 py-4 text-center text-xs font-semibold text-white/40">
                    Esperando outros pilotos… chame um amigo com o código acima.
                  </li>
                )}
              </ul>
            </div>

            {/* Ações */}
            <div className="anim-fade-up flex flex-col gap-2.5" style={{ animationDelay: "0.12s" }}>
              {net.host ? (
                <button
                  type="button"
                  onClick={onStart}
                  disabled={status !== "online"}
                  className="btn-primary flex items-center justify-center gap-2 disabled:opacity-40"
                >
                  <Play className="h-5 w-5" /> INICIAR CORRIDA — {trackName.toUpperCase()}
                </button>
              ) : (
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-4 text-center text-sm font-bold text-white/55">
                  <Loader2 className="mr-2 inline h-4 w-4 animate-spin text-emerald-300" />
                  Aguardando o anfitrião iniciar…
                </div>
              )}
              <button type="button" onClick={leave} className="rounded-2xl bg-white/[0.05] px-4 py-3 font-display text-xs font-black tracking-widest text-white/60 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white">
                SAIR DA SALA
              </button>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
