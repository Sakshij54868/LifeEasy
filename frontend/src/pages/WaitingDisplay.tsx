import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { HeartPulse, Maximize, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

type Board = { doctor: string; department: string; room: string; serving: { token_no: string; status: string }[]; next: { token_no: string; status: string }[]; waiting: number; est_wait_min: number };
type DisplayData = { hospital: string; date: string; boards: Board[]; recent_calls: { token_no: string; room: string; called_at: string }[] };

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const chime = () => {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
  [660, 880].forEach((f, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.35 + 0.3);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + i * 0.35);
    o.stop(ctx.currentTime + i * 0.35 + 0.32);
  });
};

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="text-right" data-testid="display-clock">
      <div className="text-4xl font-semibold tabular-nums">{now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })}</div>
      <div className="text-sm text-teal-200">{now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" })}</div>
    </div>
  );
}

function DoctorBoard({ b, flash }: { b: Board; flash: boolean }) {
  return (
    <div data-testid={`display-board-${b.room.replace(/\s+/g, "-")}`} className={cn("flex flex-col rounded-2xl border bg-white/[0.04] p-6", flash ? "display-flash border-amber-300" : "border-white/10")}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-2xl font-semibold text-white">{b.room}</div>
          <div className="text-base text-teal-100">{b.doctor} · {b.department}</div>
        </div>
        <div className="rounded-full bg-white/10 px-3 py-1 text-sm text-teal-100">{b.waiting} waiting · ~{b.est_wait_min} min</div>
      </div>
      <div className="mt-6 text-sm font-medium uppercase tracking-[0.2em] text-teal-300">Now serving</div>
      <div className="mt-1 min-h-[96px] text-7xl font-bold tabular-nums tracking-tight text-white xl:text-8xl" data-testid="display-serving">
        {b.serving.length ? b.serving.map((s) => s.token_no).join(" · ") : <span className="text-4xl font-medium text-white/40">—</span>}
      </div>
      <div className="mt-auto pt-6">
        <div className="mb-2 text-sm text-teal-200">Next in line</div>
        <div className="flex flex-wrap gap-2">
          {b.next.length ? b.next.map((n) => (
            <span key={n.token_no} className={cn("rounded-lg px-4 py-2 text-2xl font-semibold tabular-nums", n.status === "near_turn" ? "bg-amber-300 text-slate-900" : "bg-white/10 text-white")}>{n.token_no}</span>
          )) : <span className="text-lg text-white/40">No one waiting</span>}
        </div>
      </div>
    </div>
  );
}

export default function WaitingDisplay() {
  const { data, isError } = useQuery<DisplayData>({
    queryKey: ["display"],
    queryFn: async () => (await axios.get(`${API}/display`)).data,
    refetchInterval: 4000,
  });
  const [sound, setSound] = useState(false);
  const [flashRooms, setFlashRooms] = useState<string[]>([]);
  const lastCalls = useRef<string | null>(null);

  useEffect(() => {
    if (!data) return;
    const key = data.recent_calls.map((c) => c.token_no).join(",");
    if (lastCalls.current !== null && key !== lastCalls.current && data.recent_calls[0]) {
      const known = lastCalls.current.split(",");
      const fresh = data.recent_calls.filter((c) => !known.includes(c.token_no)).map((c) => c.room);
      if (fresh.length) {
        setFlashRooms(fresh);
        if (sound) chime();
        setTimeout(() => setFlashRooms([]), 6000);
      }
    }
    lastCalls.current = key;
  }, [data, sound]);

  return (
    <div className="min-h-screen bg-[#062a2e] text-white" data-testid="waiting-display">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-4 py-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-white text-teal-800"><HeartPulse className="h-8 w-8" /></div>
          <div>
            <div className="text-2xl font-semibold sm:text-3xl">{data?.hospital ?? "Life Easy"} · OPD</div>
            <div className="text-teal-200">Please wait for your token number. Alerts also arrive on SMS / WhatsApp.</div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <a href="/" data-testid="display-home-link" className="rounded-lg border border-white/20 px-3 py-2 text-sm hover:bg-white/10">← Home</a>
          <button data-testid="display-sound-toggle" onClick={() => setSound((s) => !s)} className="rounded-lg border border-white/20 p-2.5 hover:bg-white/10" aria-label="Toggle chime">
            {sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <button data-testid="display-fullscreen-btn" onClick={() => document.documentElement.requestFullscreen?.()} className="rounded-lg border border-white/20 p-2.5 hover:bg-white/10" aria-label="Full screen">
            <Maximize className="h-5 w-5" />
          </button>
          <Clock />
        </div>
      </header>
      {isError && <div className="px-8 py-4 text-amber-300">Connection lost. Retrying…</div>}
      <main className="grid gap-6 p-4 sm:p-8 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-6 md:grid-cols-2">
          {data?.boards.map((b) => <DoctorBoard key={b.room} b={b} flash={flashRooms.includes(b.room)} />)}
        </div>
        <aside className="rounded-2xl border border-white/10 bg-white/[0.04] p-6" data-testid="display-recent-calls">
          <div className="mb-4 text-sm font-medium uppercase tracking-[0.2em] text-teal-300">Recently called</div>
          <ul className="space-y-3">
            {data?.recent_calls.length ? data.recent_calls.map((c, i) => (
              <li key={c.token_no} className={cn("flex items-center justify-between rounded-xl px-4 py-3", i === 0 ? "bg-amber-300 text-slate-900" : "bg-white/5")}>
                <span className="text-3xl font-bold tabular-nums">{c.token_no}</span>
                <span className="text-right text-lg font-medium">→ {c.room}</span>
              </li>
            )) : <li className="text-white/40">No tokens called yet</li>}
          </ul>
        </aside>
      </main>
      <footer className="px-8 pb-6 text-sm text-white/40">Only token numbers are shown to protect patient privacy · Demo hospital, synthetic data</footer>
    </div>
  );
}
