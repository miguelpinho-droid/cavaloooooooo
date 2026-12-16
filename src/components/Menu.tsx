import { useMemo, useState } from "react";
import { ArrowRight, Gamepad2, Route, Settings as SettingsIcon, X, Play, Volume2, CarFront, ChevronDown, Keyboard } from "lucide-react";
import canyonImg from "../assets/tracks/canyon.jpg";
import driftparkImg from "../assets/tracks/driftpark.jpg";
import serraImg from "../assets/tracks/serra.jpg";
import tougeHero from "../assets/tracks/menu-touge-hero.jpg";
import { computeStats, specs } from "../game/parts";
import { TRACKS, buildTrack } from "../game/tracks";
import type { GameMode, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";

const TRACK_IMG: Record<string, string> = { "monte-akina": tougeHero, "porto-noite": driftparkImg, "serra-vento": serraImg, "canion-terra": canyonImg };
interface MenuProps { trackId: string; save: SaveData; onSelectTrack: (id: string) => void; onGarage: () => void; onStart: (mode: GameMode) => void; onMultiplayer: () => void; onSettings: () => void }

export function Menu({ trackId, save, onSelectTrack, onGarage, onStart, onMultiplayer, onSettings }: MenuProps) {
  const [help, setHelp] = useState(false);
  const [campaign, setCampaign] = useState(true);
  const selected = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const meta = useMemo(() => { const b = buildTrack(selected); const hs = b.samples.map((p) => p.h); return { km: (b.length * .1) / 1000, zones: b.zones.length, climb: Math.round(Math.max(...hs) - Math.min(...hs)) }; }, [selected]);
  const best = save.bests[selected.id];
  const sp = useMemo(() => specs(computeStats(save.build)), [save.build]);
  const start = () => onStart(campaign ? "race" : "free");
  return <div className="relative h-full min-h-0 overflow-hidden bg-[#09110f] text-white">
    <img key={selected.id} src={TRACK_IMG[selected.id]} alt="" className="absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700" />
    <div className="absolute inset-0 bg-gradient-to-r from-[#07100e]/95 via-[#07100e]/73 via-45% to-[#07100e]/20" />
    <div className="absolute inset-0 bg-gradient-to-t from-[#07100e]/90 via-transparent to-[#07100e]/35" />
    <div className="relative z-10 flex h-full flex-col px-5 sm:px-8 lg:px-12">
      <header className="flex h-[78px] shrink-0 items-center justify-between border-b border-white/15">
        <div className="flex w-[195px] shrink-0 items-center gap-2"><div className="flex -skew-x-12 gap-1 text-lime-300"><i className="h-6 w-2 bg-lime-300"/><i className="mt-1 h-5 w-2 bg-lime-300"/><i className="mt-2 h-4 w-2 bg-lime-300"/></div><div className="font-display text-sm font-black italic tracking-tight">TOUGE<div className="-mt-1 text-[7px] tracking-[.48em] text-white/65">DRIFT KING</div></div></div>
        <nav className="nice-scroll flex h-full min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto sm:gap-3 lg:gap-7">
          <button onClick={() => { setCampaign(true); }} className="menu-nav active"><Play className="h-3 w-3 fill-current"/> JOGAR</button>
          <button onClick={onGarage} className="menu-nav">GARAGEM</button><button onClick={onGarage} className="menu-nav">CONCESSIONÁRIA</button><button onClick={onGarage} className="menu-nav">VEÍCULOS</button><button onClick={onGarage} className="menu-nav">RECORDES</button><button onClick={onSettings} className="menu-nav"><SettingsIcon className="h-3.5 w-3.5"/> CONFIGURAÇÕES</button>
        </nav>
        <div className="flex w-[195px] shrink-0 items-center justify-end gap-4"><button className="hidden text-white/75 hover:text-lime-200 sm:block" title="Áudio"><Volume2 className="h-4 w-4"/></button><div className="border-l border-white/15 pl-4 text-right"><div className="text-[7px] font-bold tracking-[.22em] text-white/45">CARTEIRA</div><div className="font-display text-xs font-black text-lime-300">¥ {save.credits.toLocaleString("pt-BR")}</div></div><button onClick={onMultiplayer} title="Multiplayer" className="hidden rounded-full border border-white/25 p-2 hover:border-lime-300 sm:block"><Gamepad2 className="h-4 w-4"/></button></div>
      </header>
      <main className="relative flex min-h-0 flex-1 items-center">
        <section className="anim-fade-up relative z-10 w-full max-w-[490px] pb-5 pt-4 lg:pb-10">
          <div className="mb-8 flex items-center gap-3 text-[9px] font-black tracking-[.25em] text-white/75"><span className="h-[2px] w-5 bg-lime-300"/> NAS CURVAS, VOCÊ SE ENCONTRA.</div>
          <p className="font-display text-[clamp(4.2rem,9vw,8.3rem)] font-black italic leading-[.72] tracking-[-.075em] text-[#f2f4ec]">TOUGE</p>
          <h1 className="mt-5 font-display text-[clamp(4.2rem,9vw,8.3rem)] font-black italic leading-[.78] tracking-[-.075em] text-lime-300">DRIFT<span className="text-lime-200">.</span></h1>
          <p className="mt-7 max-w-[300px] text-sm font-medium leading-relaxed text-white/70">Desça a serra no seu ritmo. Domine cada curva, ganhe créditos e prepare seu Nissan GT-R.</p>
          <div className="mt-7 flex h-10 w-[278px] border border-white/20 bg-black/25 text-[10px] font-black tracking-widest"><button onClick={()=>setCampaign(false)} className={cn("flex flex-1 items-center justify-center gap-2 transition",!campaign?"border-b-2 border-lime-300 text-lime-200":"text-white/55 hover:text-white")}><small className="text-[7px] text-lime-300">01</small> LIVRE</button><button onClick={()=>setCampaign(true)} className={cn("flex flex-1 items-center justify-center gap-2 transition",campaign?"border-b-2 border-lime-300 text-lime-200":"text-white/55 hover:text-white")}><small className="text-[7px] text-lime-300">02</small> CAMPANHA</button></div>
          <div className="mt-2.5 flex items-center gap-4"><button onClick={start} className="group flex h-[55px] w-[278px] items-center justify-between bg-lime-300 px-5 font-display text-sm font-black tracking-wide text-[#142016] shadow-[0_8px_35px_#a3e63535] transition hover:bg-lime-200 active:scale-[.99]"><span>{campaign?"INICIAR CAMPANHA":"DIRIGIR LIVREMENTE"}</span><ArrowRight className="h-5 w-5 transition group-hover:translate-x-1"/></button><button onClick={()=>setHelp(true)} className="flex items-center gap-1.5 whitespace-nowrap text-[8px] font-black tracking-[.18em] text-white/65 hover:text-lime-200"><Gamepad2 className="h-3.5 w-3.5"/> COMO JOGAR</button></div>
          <div className="mt-4 flex w-[278px] items-stretch border-l-2 border-lime-300/70 bg-[#07100f]/70 p-2 ring-1 ring-white/10 backdrop-blur-md"><div className="grid w-14 shrink-0 place-items-center border-r border-white/10 text-lime-200"><Route className="h-5 w-5"/></div><div className="min-w-0 flex-1 px-3"><div className="text-[7px] font-black tracking-[.2em] text-white/45">SEU PRÓXIMO TRAÇADO</div><div className="truncate font-display text-sm font-black">{selected.name.toUpperCase()}</div><div className="mt-0.5 flex items-center gap-2 text-[7px] text-white/55"><span>{selected.place.split("·")[0].trim()}</span><span>•</span><span>{meta.km.toFixed(1)} km</span><span>•</span><span>{meta.zones} zonas</span>{best&&<><span>•</span><span>REC {best.score.toLocaleString("pt-BR")}</span></>}</div></div><select aria-label="Escolher pista" value={trackId} onChange={e=>onSelectTrack(e.target.value)} className="w-6 cursor-pointer appearance-none bg-transparent text-transparent"><option value={trackId}>{selected.name}</option>{TRACKS.filter(t=>t.id!==trackId).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><button onClick={()=>onSelectTrack(TRACKS[(TRACKS.findIndex(t=>t.id===trackId)+1)%TRACKS.length].id)} aria-label="Próxima pista" className="px-2 text-white/60 hover:text-lime-200"><ChevronDown className="h-4 w-4"/></button></div>
        </section>
        <aside className="pointer-events-none absolute inset-y-3 right-[-6%] hidden w-[67%] lg:block"><CarPreview build={save.build} transparent className="absolute inset-0 opacity-95"/><div className="absolute bottom-[7%] right-[4%] text-right drop-shadow-lg"><div className="text-[8px] font-black tracking-[.25em] text-white/65">NISSAN GT-R · R35</div><div className="font-display text-3xl font-black italic">GT-R <span className="text-lime-300">R35</span></div><div className="mt-1 flex justify-end gap-3 text-[9px] font-bold text-white/60"><span>{sp.hp} CV</span><span>{sp.topKmh} KM/H</span><span>{sp.kg} KG</span></div></div><div className="absolute bottom-[7%] left-[5%] flex items-center gap-2 rounded-full border border-lime-200/30 bg-black/30 px-3 py-1.5 text-[8px] font-black tracking-[.18em] text-lime-100"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-lime-300"/> PRONTO PARA CORRER</div></aside>
      </main>
      <footer className="flex h-[42px] shrink-0 items-center justify-between border-t border-white/15 text-[7px] font-black tracking-[.15em] text-white/55"><div className="flex items-center gap-2"><Keyboard className="h-3.5 w-3.5"/><span className="rounded border border-white/25 px-1.5 py-1">W A S D</span> DIRIGIR <span className="rounded border border-white/25 px-1.5 py-1">SPACE</span> DRIFT <span className="rounded border border-white/25 px-1.5 py-1">ESC</span> PAUSAR</div><button className="hidden items-center gap-2 hover:text-lime-200 md:flex" onClick={onGarage}><CarFront className="h-3.5 w-3.5"/> TOYOTA SPRINTER TRUENO <span className="text-white/35">→ NISSAN GT-R R35</span></button><div>PROGRESSO LOCAL · v2.1</div></footer>
      {help&&<div className="absolute inset-0 z-30 grid place-items-center bg-black/75 p-4 backdrop-blur-sm" onClick={()=>setHelp(false)}><div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#0b1512] p-6" onClick={e=>e.stopPropagation()}><div className="mb-4 flex items-center justify-between"><b className="font-display tracking-[.2em]">COMO JOGAR</b><button onClick={()=>setHelp(false)} aria-label="Fechar"><X className="h-5 w-5"/></button></div><div className="space-y-2 text-sm">{([["W / ↑","Acelerar"],["S / ↓","Frear / ré"],["A D / ← →","Virar"],["ESPAÇO","Freio de mão / iniciar drift"],["C","Câmera interna / externa"],["E / Q","Trocar marcha"],["R","Reposicionar"],["P / ESC","Pausar"]] as Array<[string,string]>).map(([k,d])=><div key={k} className="flex justify-between gap-4"><span className="key-cap px-2">{k}</span><span>{d}</span></div>)}</div></div></div>}
    </div>
  </div>;
}
