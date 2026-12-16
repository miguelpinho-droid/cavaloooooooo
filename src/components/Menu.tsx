import { useMemo, useState, type ReactNode } from "react";
import { Check, Coins, Gamepad2, Gauge, HelpCircle, Infinity as InfinityIcon, MoveVertical, Route, Settings as SettingsIcon, Target, Trophy, Wrench, X, Play, ChevronDown } from "lucide-react";
import canyonImg from "../assets/tracks/canyon.jpg";
import driftparkImg from "../assets/tracks/driftpark.jpg";
import serraImg from "../assets/tracks/serra.jpg";
import tougeImg from "../assets/tracks/touge.jpg";
import { computeStats, specs } from "../game/parts";
import { TRACKS, buildTrack } from "../game/tracks";
import type { GameMode, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";

const TRACK_IMG: Record<string, string> = { "monte-akina": tougeImg, "porto-noite": driftparkImg, "serra-vento": serraImg, "canion-terra": canyonImg };
interface MenuProps { trackId: string; save: SaveData; onSelectTrack: (id: string) => void; onGarage: () => void; onStart: (mode: GameMode) => void; onMultiplayer: () => void; onSettings: () => void }
const glass = "rounded-3xl bg-[#07131b]/75 ring-1 ring-white/15 shadow-[0_24px_70px_-24px_rgba(0,0,0,.8)] backdrop-blur-xl";

export function Menu({ trackId, save, onSelectTrack, onGarage, onStart, onMultiplayer, onSettings }: MenuProps) {
  const [help, setHelp] = useState(false);
  const selected = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const meta = useMemo(() => { const b = buildTrack(selected); const hs = b.samples.map((p) => p.h); return { km: (b.length * .1) / 1000, zones: b.zones.length, climb: Math.round(Math.max(...hs) - Math.min(...hs)) }; }, [selected]);
  const best = save.bests[selected.id];
  const sp = useMemo(() => specs(computeStats(save.build)), [save.build]);
  return <div className="relative h-full overflow-hidden bg-[#061019] text-white">
    <img key={selected.id} src={TRACK_IMG[selected.id]} alt="" className="kenburns absolute inset-0 h-full w-full object-cover opacity-80" />
    <div className="absolute inset-0 bg-gradient-to-r from-[#061019]/90 via-[#061019]/55 to-[#061019]/50" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#061019]/95 via-transparent to-[#061019]/45" />
    <div className="relative z-10 flex h-full flex-col">
      <header className="mx-auto flex w-full max-w-[1500px] items-center gap-5 border-b border-white/10 bg-[#061019]/65 px-4 py-3 backdrop-blur-xl md:px-8">
        <div className="flex shrink-0 items-center gap-2.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-lime-300 to-emerald-500 text-[#102018] shadow-[0_0_25px_#a3e63566]"><Gauge className="h-5 w-5" /></div><div className="font-display text-sm font-black tracking-[.17em] md:text-base">DRIFT<span className="text-lime-300">KING</span><div className="text-[8px] tracking-[.34em] text-white/45">STREET EDITION</div></div></div>
        <nav className="nice-scroll flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto md:gap-3">
          <button onClick={() => onStart("race")} className="menu-nav active"><Play className="h-3 w-3 fill-current" /> JOGAR</button>
          <button onClick={onGarage} className="menu-nav">GARAGEM</button><button onClick={onGarage} className="menu-nav">CONCESSIONÁRIA</button><button onClick={onGarage} className="menu-nav">VEÍCULOS</button><button onClick={onGarage} className="menu-nav">RECORDES</button>
          <button onClick={onSettings} className="menu-nav"><SettingsIcon className="h-3.5 w-3.5" /> CONFIGURAÇÕES</button>
          <button onClick={onMultiplayer} className="menu-nav"><Gamepad2 className="h-3.5 w-3.5" /> ONLINE</button>
        </nav>
        <div className="flex shrink-0 items-center gap-2 rounded-full border border-lime-200/25 bg-black/30 px-3 py-2 font-display text-xs font-black text-lime-200"><Coins className="h-4 w-4" />{save.credits.toLocaleString("pt-BR")}</div>
      </header>
      <main className="nice-scroll mx-auto grid w-full max-w-[1500px] flex-1 grid-cols-1 items-center gap-4 overflow-y-auto px-4 py-5 md:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,520px)] lg:gap-8">
        <section className="anim-fade-up min-w-0">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-lime-200/35 bg-lime-300/10 px-3 py-1.5 text-[10px] font-black tracking-[.23em] text-lime-200"><span className="h-2 w-2 animate-pulse rounded-full bg-lime-300" /> TEMPORADA · ESTRADAS ABERTAS</div>
          <div className="text-[11px] font-black tracking-[.3em] text-cyan-200">{selected.place.toUpperCase()}</div>
          <h1 className="mt-2 max-w-3xl font-display text-4xl font-black italic leading-[.96] text-white drop-shadow-xl sm:text-5xl md:text-7xl">{selected.name}<span className="text-lime-300">.</span></h1>
          <p className="mt-3 max-w-xl text-sm font-semibold text-white/75 md:text-base">{selected.tagline} Escolha seu traçado e acelere.</p>
          <div className="mt-5 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4"><Stat icon={<Route />} label="Volta" value={`${meta.km.toFixed(2)} km`} /><Stat icon={<MoveVertical />} label="Desnível" value={meta.climb > 2 ? `${meta.climb} m` : "Plana"} /><Stat icon={<Target />} label="Zonas" value={String(meta.zones)} /><Stat icon={<Trophy />} label="Recorde" value={best ? best.score.toLocaleString("pt-BR") : "—"} /></div>
          <div className="mt-6 flex items-center gap-2 text-[10px] font-black tracking-[.25em] text-white/55">SELECIONE A PISTA <ChevronDown className="h-3.5 w-3.5 text-lime-300" /></div>
          <div className="mt-2 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">{TRACKS.map((t) => { const active = t.id === selected.id; return <button key={t.id} onClick={() => onSelectTrack(t.id)} className={cn("group relative h-[78px] overflow-hidden rounded-2xl text-left ring-1 transition hover:-translate-y-0.5", active ? "ring-lime-300 shadow-[0_0_22px_#a3e63550]" : "ring-white/15 opacity-80 hover:opacity-100")}><img src={TRACK_IMG[t.id]} alt="" className="absolute inset-0 h-full w-full object-cover transition group-hover:scale-105" /><div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent"/><div className="absolute bottom-2 left-2 right-2 truncate text-[11px] font-black">{t.name}</div>{active && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-lime-300 text-black"><Check className="h-3.5 w-3.5" /></span>}</button>; })}</div>
          <div className="mt-5 flex flex-wrap gap-2"><Action onClick={() => onStart("free")} icon={<InfinityIcon className="h-4 w-4" />} title="MODO LIVRE" sub="Treino aberto" compact /><Action onClick={onMultiplayer} icon={<Gamepad2 className="h-4 w-4" />} title="MULTIPLAYER" sub="Jogue com amigos" compact /></div>
        </section>
        <aside className="anim-fade-up flex min-w-0 flex-col gap-3 lg:pl-2" style={{ animationDelay: ".08s" }}>
          <div className={cn(glass,"relative overflow-hidden border border-white/10")}><div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_100%,rgba(163,230,53,.2),transparent_60%)]"/><div className="relative h-52 sm:h-64"><CarPreview build={save.build} className="absolute inset-0" /><div className="absolute left-4 top-4"><div className="text-[9px] font-black tracking-[.3em] text-lime-200">GARAGEM · SEU CARRO</div><div className="font-display text-xl font-black italic">KAZE R32</div></div><button onClick={onGarage} className="absolute right-4 top-4 rounded-full border border-white/20 bg-black/35 px-3 py-1.5 text-[9px] font-black tracking-widest hover:border-lime-200">PERSONALIZAR <Wrench className="ml-1 inline h-3 w-3" /></button></div><div className="relative grid grid-cols-4 border-t border-white/10 bg-black/25 text-center">{([[sp.hp,"cv"],[sp.topKmh,"km/h"],[`${sp.angleDeg}°`,"ângulo"],[sp.kg,"kg"]] as Array<[string|number,string]>).map(([v,l],i)=><div key={l} className={cn("py-2.5",i>0&&"border-l border-white/10")}><div className="font-num font-display text-sm font-black text-white">{v}</div><div className="text-[9px] font-bold uppercase tracking-wider text-white/45">{l}</div></div>)}</div></div>
          <button onClick={() => onStart("race")} className="group btn-shine flex items-center justify-between rounded-2xl bg-gradient-to-r from-lime-300 via-lime-400 to-emerald-400 px-5 py-4 text-left text-[#102018] shadow-[0_14px_44px_-14px_#a3e635bb] transition hover:brightness-110 active:scale-[.99]"><span><span className="block font-display text-xl font-black italic tracking-wide">JOGAR AGORA</span><span className="block text-[11px] font-bold text-[#19321c]/75">CORRIDA · 3 RIVAIS · 3 VOLTAS</span></span><span className="grid h-12 w-12 place-items-center rounded-full bg-[#16301b]/10 transition group-hover:translate-x-1"><Play className="h-6 w-6 fill-current" /></span></button>
          <div className="flex items-center justify-between px-1 text-[10px] font-bold tracking-wider text-white/45"><span>ENTER · CORRIDA RÁPIDA</span><button className="flex items-center gap-1 hover:text-white" onClick={() => setHelp(true)}><HelpCircle className="h-3.5 w-3.5"/> CONTROLES</button></div>
        </aside>
      </main>
      {help && <div className="anim-fade-in absolute inset-0 z-30 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={() => setHelp(false)}><div className="anim-pop w-full max-w-sm rounded-2xl bg-[#0b1720] p-6 ring-1 ring-white/15" onClick={e=>e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><b className="font-display tracking-[.2em]">CONTROLES</b><button onClick={()=>setHelp(false)} aria-label="Fechar"><X className="h-5 w-5"/></button></div><div className="space-y-2 text-sm">{([["W / ↑","Acelerar"],["S / ↓","Frear / ré"],["A D / ← →","Virar"],["ESPAÇO","Freio de mão / drift"],["C","Câmera 1ª / 3ª pessoa"],["E / Q","Trocar marcha"],["R","Reposicionar"],["P / ESC","Pausar"]] as Array<[string,string]>).map(([k,d])=><div key={k} className="flex justify-between gap-4"><span className="key-cap px-2">{k}</span><span>{d}</span></div>)}</div></div></div>}
    </div></div>;
}
function Stat({icon,label,value}:{icon:ReactNode;label:string;value:string}) { return <div className="rounded-xl border border-white/10 bg-[#08131b]/65 px-3 py-2"><div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[.16em] text-white/55"><span className="h-3.5 w-3.5 text-lime-300">{icon}</span>{label}</div><div className="mt-0.5 font-num font-display text-sm font-black">{value}</div></div>; }
function Action({onClick,icon,title,sub,compact}:{onClick:()=>void;icon:ReactNode;title:string;sub:string;compact?:boolean}) { return <button onClick={onClick} className={cn("group flex items-center gap-3 rounded-xl border border-white/15 bg-[#061019]/65 px-3 py-2.5 text-left transition hover:border-lime-200/60 hover:bg-lime-300/10",compact&&"min-w-[145px]")}><span className="grid h-8 w-8 place-items-center rounded-lg bg-lime-300/15 text-lime-200">{icon}</span><span><span className="block text-[10px] font-black tracking-wider">{title}</span><span className="block text-[9px] text-white/50">{sub}</span></span></button>; }
