import { useMemo, useState } from "react";
import { ArrowRight, CarFront, ChevronRight, Coins, Gamepad2, Moon, Play, Settings as SettingsIcon, Sun, Wrench, X } from "lucide-react";
import driftparkImg from "../assets/tracks/driftpark.jpg";
import tougeHero from "../assets/tracks/menu-touge-hero.jpg";
import { computeStats, specs } from "../game/parts";
import { TRACKS, buildTrack, formatTime } from "../game/tracks";
import type { GameMode, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";

const TRACK_IMG: Record<string, string> = { "monte-akina": tougeHero, "porto-noite": driftparkImg };
interface MenuProps { trackId: string; save: SaveData; timeMode: "auto" | "day" | "night"; onSelectTrack: (id: string) => void; onTimeSelect: (time: "day" | "night") => void; onGarage: () => void; onStart: (mode: GameMode) => void; onMultiplayer: () => void; onSettings: () => void }

export function Menu({ trackId, save, timeMode, onSelectTrack, onTimeSelect, onGarage, onStart, onMultiplayer, onSettings }: MenuProps) {
  const [help, setHelp] = useState(false);
  const [showRecords, setShowRecords] = useState(false);
  const selected = TRACKS.find(t => t.id === trackId) ?? TRACKS[0];
  const stats = useMemo(() => {
    const built = buildTrack(selected);
    const xs = built.samples.map(p => p.x), ys = built.samples.map(p => p.y), hs = built.samples.map(p => p.h);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const points = built.samples.filter((_, i) => i % 7 === 0);
    const path = points.map((p, i) => `${i ? "L" : "M"}${7 + ((p.x - minX) / (maxX - minX || 1)) * 86},${7 + ((p.y - minY) / (maxY - minY || 1)) * 86}`).join(" ") + " Z";
    return { km: built.length * .1 / 1000, turns: built.zones.length, climb: Math.round(Math.max(...hs) - Math.min(...hs)), path };
  }, [selected]);
  const best = save.bests[selected.id];
  const carStats = useMemo(() => specs(computeStats(save.build)), [save.build]);
  const currentTime = timeMode === "night" ? "night" : "day";
  return <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#080d0e] text-white">
    <img key={selected.id} src={TRACK_IMG[selected.id]} alt="" className="absolute inset-0 h-full w-full object-cover object-center" />
    <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(5,12,12,.96)_0%,rgba(5,12,12,.82)_36%,rgba(5,12,12,.27)_76%,rgba(5,12,12,.7)_100%)]" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#070c0c]/95 via-transparent to-[#070c0c]/60" />
    <header className="relative z-20 mx-auto flex h-[74px] w-full max-w-[1600px] shrink-0 items-center justify-between border-b border-white/15 px-4 sm:px-8 xl:px-12">
      <div className="flex w-[190px] shrink-0 items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl border border-orange-500/40 bg-orange-500/10 font-display text-sm font-black italic text-orange-400">DK</div><div className="font-display text-sm font-black tracking-[.14em]">DRIFT<span className="text-orange-500"> KING</span><div className="mt-0.5 text-[7px] tracking-[.38em] text-white/45">MOUNTAIN MOTORSPORT</div></div></div>
      <nav className="nice-scroll flex h-full min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto md:gap-2 xl:gap-5">
        <button onClick={()=>onStart("race")} className="menu-nav active"><Play className="h-3 w-3 fill-current"/> JOGAR</button><button onClick={onGarage} className="menu-nav">GARAGEM</button><button onClick={onGarage} className="menu-nav">VEÍCULOS</button><button onClick={()=>setShowRecords(true)} className="menu-nav">RECORDES</button><button onClick={onSettings} className="menu-nav"><SettingsIcon className="h-3.5 w-3.5"/> CONFIGURAÇÕES</button>
      </nav>
      <div className="flex w-[190px] shrink-0 items-center justify-end gap-3"><button onClick={onMultiplayer} aria-label="Multiplayer" title="Multiplayer" className="rounded-full border border-white/20 p-2 text-white/75 hover:border-orange-500 hover:text-orange-400"><Gamepad2 className="h-4 w-4"/></button><div className="border-l border-white/20 pl-3 text-right"><div className="text-[7px] font-black tracking-[.2em] text-white/45">CRÉDITOS</div><div className="font-display text-xs font-black text-orange-500"><Coins className="mr-1 inline h-3 w-3"/>{save.credits.toLocaleString("pt-BR")}</div></div></div>
    </header>

    <main className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col px-4 sm:px-8 xl:px-12">
      <section className="relative flex min-h-0 flex-1 items-center">
        <div className="anim-fade-up relative z-10 w-full max-w-[450px] pb-4 pt-5 lg:pt-0">
          <div className="mb-5 inline-flex items-center gap-2 text-[9px] font-black tracking-[.24em] text-white/70"><span className="h-px w-7 bg-orange-500"/> PILOTE SUA LINHA. DOMINE A SERRA.</div>
          <h1 className="font-display text-[clamp(3.5rem,7vw,6.9rem)] font-black italic leading-[.78] tracking-[-.07em]"><span className="text-white">DRIFT</span><br/><span className="text-orange-500">KING</span><span className="text-white">.</span></h1>
          <p className="mt-6 max-w-[330px] text-sm leading-relaxed text-white/70">Cada curva é sua. Construa seu Nissan GT-R, escolha a estrada e desenhe o drift perfeito.</p>
          <div className="mt-6 flex flex-wrap gap-2"><button onClick={()=>onStart("race")} className="group flex h-12 items-center gap-5 bg-orange-500 px-5 font-display text-xs font-black tracking-[.1em] text-[#21130e] transition hover:bg-orange-400"><span>INICIAR CORRIDA</span><ArrowRight className="h-4 w-4 transition group-hover:translate-x-1"/></button><button onClick={()=>onStart("free")} className="flex h-12 items-center gap-2 border border-white/25 bg-black/25 px-4 font-display text-[10px] font-black tracking-widest hover:border-orange-400 hover:text-orange-300"><CarFront className="h-4 w-4"/> MODO LIVRE</button></div>
          <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[9px] font-black tracking-[.1em] text-white/60"><span className="inline-flex items-center gap-1"><span className="key-cap !h-6 !min-w-0 !px-1.5">W</span> ACELERA</span><span className="inline-flex items-center gap-1"><span className="key-cap !h-6 !min-w-0 !px-1.5">A D</span> VIRA</span><span className="inline-flex items-center gap-1"><span className="key-cap !h-6 !min-w-0 !px-1.5">ESPAÇO</span> INICIA O DRIFT</span><button onClick={()=>setHelp(true)} className="ml-1 text-orange-300 hover:text-orange-200">CONTROLES + DICAS</button></div>
        </div>
        <aside className="pointer-events-none absolute inset-y-0 right-[-2%] hidden w-[68%] lg:block"><CarPreview build={save.build} transparent className="absolute inset-0 opacity-95"/><div className="absolute bottom-6 right-2 text-right drop-shadow-xl"><div className="text-[8px] font-black tracking-[.26em] text-white/65">GARAGEM ATUAL</div><div className="font-display text-2xl font-black italic">NISSAN GT-R <span className="text-orange-500">R35</span></div><div className="mt-1 text-[9px] font-bold tracking-wider text-white/60">{carStats.hp} CV <span className="mx-1 text-orange-500">·</span> {carStats.topKmh} KM/H <span className="mx-1 text-orange-500">·</span> {carStats.kg} KG</div></div></aside>
      </section>

      <section className="relative z-20 mb-3 grid shrink-0 grid-cols-1 gap-3 rounded-2xl border border-white/15 bg-[#07100f]/82 p-3 shadow-[0_16px_45px_#0008] backdrop-blur-xl md:grid-cols-[250px_minmax(0,1fr)]">
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-black/25 p-2.5">
          <div className="flex items-center justify-between"><div><div className="text-[7px] font-black tracking-[.2em] text-orange-400">PISTA SELECIONADA</div><div className="mt-1 max-w-[160px] truncate font-display text-xs font-black">{selected.name}</div></div><span className="text-[8px] font-bold text-white/45">{stats.km.toFixed(1)} KM</span></div>
          <svg viewBox="0 0 100 100" className="mx-auto my-1 h-[65px] w-full max-w-[150px]" aria-label={`Traçado de ${selected.name}`}><path d={stats.path} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round"/><path d={stats.path} fill="none" stroke="#fb923c" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/><circle cx="50" cy="50" r="0" fill="none"/></svg>
          <div className="flex justify-between text-[7px] font-bold text-white/45"><span>{stats.turns} ZONAS</span><span>{stats.climb} M SUBIDA</span>{best&&<span>REC {best.score.toLocaleString("pt-BR")}</span>}</div>
          <div className="mt-2 border-t border-white/10 pt-2"><div className="mb-1.5 text-[7px] font-black tracking-[.18em] text-white/50">DIA OU NOITE</div><div className="grid grid-cols-2 gap-1"><button onClick={()=>onTimeSelect("day")} className={cn("flex items-center justify-center gap-1 rounded-md border py-1.5 text-[8px] font-black",currentTime==="day"?"border-orange-500 bg-orange-500 text-[#21130e]":"border-white/15 bg-white/[.04] text-white/65")}><Sun className="h-3 w-3"/> DIA</button><button onClick={()=>onTimeSelect("night")} className={cn("flex items-center justify-center gap-1 rounded-md border py-1.5 text-[8px] font-black",currentTime==="night"?"border-orange-500 bg-orange-500 text-[#21130e]":"border-white/15 bg-white/[.04] text-white/65")}><Moon className="h-3 w-3"/> NOITE</button></div></div>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-2">
          <div className="flex items-center justify-between"><div className="text-[8px] font-black tracking-[.2em] text-white/55">ESCOLHA SEU TRAÇADO</div><div className="hidden text-[7px] font-bold tracking-widest text-white/35 sm:block">2 PISTAS · SELECIONE UMA</div></div>
          <div className="grid min-w-0 grid-cols-2 gap-1.5 sm:grid-cols-4">{TRACKS.map(t=><button key={t.id} onClick={()=>onSelectTrack(t.id)} className={cn("group flex min-w-0 items-center gap-2 rounded-lg border px-2 py-2 text-left transition",t.id===trackId?"border-orange-500/70 bg-orange-500/10":"border-white/10 bg-white/[.03] hover:border-white/30")}><span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-md text-[8px] font-black",t.id===trackId?"bg-orange-500 text-[#21130e]":"bg-white/10 text-white/60")}>{String(TRACKS.indexOf(t)+1).padStart(2,"0")}</span><span className="min-w-0"><span className="block truncate text-[9px] font-black">{t.name}</span><span className="block truncate text-[7px] text-white/45">{t.place.split("·")[0]}</span></span>{t.id===trackId&&<ChevronRight className="ml-auto h-3 w-3 shrink-0 text-orange-400"/>}</button>)}</div>
        </div>

      </section>
    </main>
    <footer className="relative z-10 mx-auto flex h-7 w-full max-w-[1600px] shrink-0 items-center justify-between px-4 text-[7px] font-black tracking-[.17em] text-white/40 sm:px-8 xl:px-12"><span>DRIFT KING · MOUNTAIN MOTORSPORT</span><button onClick={onGarage} className="hover:text-orange-400"><Wrench className="mr-1 inline h-3 w-3"/> PERSONALIZAR VEÍCULO</button><span>PROGRESSO LOCAL</span></footer>
    {showRecords&&<div className="absolute inset-0 z-40 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={()=>setShowRecords(false)}><div className="w-full max-w-lg rounded-2xl border border-orange-500/35 bg-[#11110f] p-5 shadow-[0_20px_70px_#000b]" onClick={e=>e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><div><div className="text-[8px] font-black tracking-[.25em] text-orange-400">SEU HISTÓRICO</div><b className="font-display text-xl italic">RECORDES</b></div><button onClick={()=>setShowRecords(false)} aria-label="Fechar"><X className="h-5 w-5"/></button></div><div className="space-y-2">{TRACKS.map(t=>{const r=save.bests[t.id];return <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[.03] px-3 py-2"><div className="min-w-0"><div className="truncate text-xs font-black">{t.name}</div><div className="text-[8px] text-white/45">{t.place}</div></div><div className="shrink-0 text-right"><div className="font-display text-sm font-black text-orange-300">{r?.score.toLocaleString("pt-BR")??"—"} <span className="text-[8px]">PTS</span></div><div className="text-[8px] text-white/50">{r?.bestLap?formatTime(r.bestLap):"Sem volta"} · Rank {r?.rank??"—"}</div></div></div>})}</div></div></div>}
    {help&&<div className="absolute inset-0 z-40 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={()=>setHelp(false)}><div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0b1512] p-6" onClick={e=>e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><b className="font-display tracking-[.2em]">CONTROLES</b><button onClick={()=>setHelp(false)} aria-label="Fechar"><X className="h-5 w-5"/></button></div><div className="space-y-2 text-sm">{([["W / ↑","Acelerar"],["S / ↓","Frear / ré"],["A D / ← →","Virar"],["ESPAÇO","Freio de mão / iniciar drift"],["C","Câmera interna / externa"],["E / Q","Trocar marcha"],["R","Reposicionar"],["P / ESC","Pausar"]] as Array<[string,string]>).map(([k,d])=><div key={k} className="flex justify-between gap-4"><span className="key-cap px-2">{k}</span><span>{d}</span></div>)}<div className="mt-4 rounded-xl border border-orange-500/25 bg-orange-500/10 p-3 text-xs leading-relaxed text-white/75"><b className="text-orange-300">COMO FAZER DRIFT</b><br/>Ganhe velocidade, vire para a curva e toque no freio de mão por um instante. Depois vire para o lado contrário para controlar a traseira. Acelere suavemente para manter o drift.</div></div></div></div>}
  </div>;
}
