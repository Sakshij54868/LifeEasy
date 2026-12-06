import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ChevronsUp, Loader2, Megaphone, Monitor, MoreHorizontal, Stethoscope, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBox, Loading, PageHeader, Panel, Stat, StatusBadge, Tag } from "@/components/common";
import { errMsg, useApi, useGet, useMe } from "@/lib/api";
import { STATUS_META, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Doctor, Notification, Token, TokenStatus } from "@/types";

type QueueData = { doctor: Doctor; date: string; tokens: Token[]; stats: Record<string, number> };
type Pending = { kind: "status"; token: Token; status: TokenStatus } | { kind: "move"; token: Token; direction: "up" | "down" | "front" };

function WalkinDialog({ open, onOpenChange, doctors, defaultDoctor }: { open: boolean; onOpenChange: (v: boolean) => void; doctors: Doctor[]; defaultDoctor: string }) {
  const api = useApi();
  const qc = useQueryClient();
  const empty = { doctor_id: defaultDoctor, patient_name: "", phone: "", age: "", gender: "", reason: "" };
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));
  useEffect(() => { if (open) setForm({ ...empty, doctor_id: defaultDoctor }); }, [open, defaultDoctor]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!form.patient_name.trim()) return toast.error("Patient name is required");
    setBusy(true);
    try {
      const { data } = await api.post("/walkins", { ...form, age: form.age ? Number(form.age) : null });
      toast.success(`Walk-in token ${data.token_no} created`, { description: form.phone ? "SMS + WhatsApp confirmation sent (mock)." : "No phone - no alerts." });
      qc.invalidateQueries({ queryKey: ["queue"] });
      qc.invalidateQueries({ queryKey: ["doctors"] });
      qc.invalidateQueries({ queryKey: ["notifications"] });
      onOpenChange(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="walkin-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Register walk-in patient</DialogTitle>
          <DialogDescription>The token joins the same queue as online bookings for this doctor.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Doctor</Label>
            <Select value={form.doctor_id} onValueChange={(v) => set("doctor_id", v)}>
              <SelectTrigger data-testid="walkin-doctor-select"><SelectValue /></SelectTrigger>
              <SelectContent>{doctors.map((d) => <SelectItem key={d.id} value={d.id}>{d.name} · {d.department}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="w-name">Patient name</Label>
            <Input id="w-name" data-testid="walkin-name-input" value={form.patient_name} onChange={(e) => set("patient_name", e.target.value)} />
          </div>
          <div className="grid grid-cols-[1fr_90px_110px] gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="w-phone">Mobile (for alerts)</Label>
              <Input id="w-phone" data-testid="walkin-phone-input" placeholder="+91 98xxx xxxxx" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="w-age">Age</Label>
              <Input id="w-age" data-testid="walkin-age-input" type="number" min={0} max={120} value={form.age} onChange={(e) => set("age", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => set("gender", v)}>
                <SelectTrigger data-testid="walkin-gender-select"><SelectValue placeholder="–" /></SelectTrigger>
                <SelectContent>{["F", "M", "Other"].map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="w-reason">Reason for visit</Label>
            <Textarea id="w-reason" data-testid="walkin-reason-input" value={form.reason} onChange={(e) => set("reason", e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button data-testid="walkin-submit-btn" onClick={submit} disabled={busy}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Create token</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReasonDialog({ pending, onClose, onConfirm }: { pending: Pending | null; onClose: () => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setReason(""); }, [pending]);
  const label = pending?.kind === "move" ? `Move ${pending.token.token_no} ${pending.direction === "front" ? "to the front" : pending.direction}` :
    pending ? `Set ${pending.token.token_no} to "${STATUS_META[pending.status].label}" out of order` : "";
  return (
    <Dialog open={!!pending} onOpenChange={(v) => !v && onClose()}>
      <DialogContent data-testid="override-dialog">
        <DialogHeader>
          <DialogTitle>Queue override</DialogTitle>
          <DialogDescription>{label}. This is logged with your name for the audit trail.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="ov-reason">Reason</Label>
          <Textarea id="ov-reason" data-testid="override-reason-input" placeholder="e.g. Senior citizen, emergency, doctor request" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button data-testid="override-confirm-btn" disabled={busy || reason.trim().length < 3}
            onClick={async () => { setBusy(true); await onConfirm(reason); setBusy(false); }}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Confirm override
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const STATUS_ACTIONS: TokenStatus[] = ["near_turn", "called", "in_consultation", "done", "no_show", "cancelled", "waiting"];

function RowActions({ t, onStatus, onMove }: { t: Token; onStatus: (t: Token, s: TokenStatus) => void; onMove: (t: Token, d: "up" | "down" | "front") => void }) {
  const inLine = ["waiting", "near_turn"].includes(t.status);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" data-testid={`row-actions-${t.token_no}`} aria-label="Token actions"><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>Set status</DropdownMenuLabel>
        {STATUS_ACTIONS.filter((s) => s !== t.status).map((s) => (
          <DropdownMenuItem key={s} data-testid={`set-status-${t.token_no}-${s}`} onClick={() => onStatus(t, s)}>{STATUS_META[s].label}</DropdownMenuItem>
        ))}
        {inLine && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Reorder (override)</DropdownMenuLabel>
            <DropdownMenuItem data-testid={`move-front-${t.token_no}`} onClick={() => onMove(t, "front")}><ChevronsUp className="mr-2 h-4 w-4" /> Move to front</DropdownMenuItem>
            <DropdownMenuItem data-testid={`move-up-${t.token_no}`} onClick={() => onMove(t, "up")}><ArrowUp className="mr-2 h-4 w-4" /> Move up</DropdownMenuItem>
            <DropdownMenuItem data-testid={`move-down-${t.token_no}`} onClick={() => onMove(t, "down")}><ArrowDown className="mr-2 h-4 w-4" /> Move down</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function QueueTable({ tokens, canConsult, onStatus, onMove }: { tokens: Token[]; canConsult: boolean; onStatus: any; onMove: any }) {
  const navigate = useNavigate();
  const rank = (s: TokenStatus) => ["called", "in_consultation", "near_turn", "waiting", "no_show", "done", "cancelled"].indexOf(s);
  const rows = [...tokens].sort((a, b) => rank(a.status) - rank(b.status) || (a.position ?? 0) - (b.position ?? 0));
  if (!rows.length) return <Empty title="No tokens in this queue today" hint="Register a walk-in or wait for online bookings." testId="queue-empty" />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm" data-testid="queue-table">
        <thead className="bg-slate-100 text-left text-xs font-medium text-slate-600">
          <tr><th className="px-3 py-2.5">Token</th><th className="px-3 py-2.5">Patient</th><th className="px-3 py-2.5">Source</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5 text-right">Pos.</th><th className="px-3 py-2.5 text-right">Est. wait</th><th className="px-3 py-2.5">Phone</th><th className="px-3 py-2.5 text-right">Actions</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((t) => (
            <tr key={t.id} data-testid={`queue-row-${t.token_no}`} className={cn("h-11", ["done", "cancelled", "no_show"].includes(t.status) && "text-slate-400")}>
              <td className="px-3 py-2 font-semibold tabular-nums">{t.token_no}</td>
              <td className="px-3 py-2"><div className="font-medium text-slate-900">{t.patient_name}{t.age ? <span className="font-normal text-slate-500"> · {t.age}y</span> : null}</div><div className="text-xs text-slate-500">{t.reason || "–"}</div></td>
              <td className="px-3 py-2"><Tag kind={t.source === "online" ? "info" : "demo"}>{t.source === "online" ? "Online" : "Walk-in"}</Tag></td>
              <td className="px-3 py-2"><StatusBadge status={t.status} testId={`status-${t.token_no}`} /></td>
              <td className="px-3 py-2 text-right tabular-nums">{t.position ?? "–"}</td>
              <td className="px-3 py-2 text-right tabular-nums">{t.position ? `${t.eta_min} min` : "–"}</td>
              <td className="whitespace-nowrap px-3 py-2 text-xs tabular-nums text-slate-600">{t.phone || "–"}</td>
              <td className="px-3 py-2">
                <div className="flex items-center justify-end gap-1">
                  {canConsult && ["called", "in_consultation", "near_turn", "waiting"].includes(t.status) && (
                    <Button size="sm" variant="outline" data-testid={`open-consult-${t.token_no}`} onClick={() => navigate(`/consultation/${t.id}`)}><Stethoscope className="mr-1.5 h-3.5 w-3.5" /> Consult</Button>
                  )}
                  <RowActions t={t} onStatus={onStatus} onMove={onMove} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AlertFeed({ doctorId }: { doctorId: string }) {
  const { data } = useGet<Notification[]>(["notifications"], "/notifications", { refetchInterval: 5000 });
  const list = (data ?? []).filter((n: any) => n.doctor_id === doctorId).slice(0, 8);
  if (!list.length) return <Empty title="No alerts sent yet" />;
  return (
    <ul className="space-y-2" data-testid="alert-feed">
      {list.map((n) => (
        <li key={n.id} className="rounded-md border border-slate-200 p-2.5 text-xs">
          <div className="mb-1 flex justify-between text-slate-500"><span><b className="uppercase text-slate-700">{n.channel}</b> · {n.to}</span><span>{time(n.created_at)}</span></div>
          <div className="text-slate-800">{n.message}</div>
        </li>
      ))}
    </ul>
  );
}

export default function QueueBoard() {
  const api = useApi();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: doctors } = useGet<Doctor[]>(["doctors"], "/doctors", { refetchInterval: 10000 });
  const visible = me?.role === "doctor" ? (doctors ?? []).filter((d) => d.id === me.doctor_id) : doctors ?? [];
  const [doctorId, setDoctorId] = useState("");
  const current = doctorId || visible[0]?.id || "";
  const { data, isLoading, error } = useGet<QueueData>(["queue", current], `/queue/${current}`, { enabled: !!current, refetchInterval: 5000 });
  const [walkin, setWalkin] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [calling, setCalling] = useState(false);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["queue"] }); qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["doctors"] }); };

  const onStatus = async (t: Token, status: TokenStatus, reason = "") => {
    try {
      await api.patch(`/tokens/${t.id}/status`, { status, reason });
      toast.success(`${t.token_no} → ${STATUS_META[status].label}`);
      setPending(null);
      refresh();
    } catch (e: any) {
      if (e?.response?.status === 400 && String(e.response.data?.detail).includes("reason")) setPending({ kind: "status", token: t, status });
      else toast.error(errMsg(e));
    }
  };
  const onMove = (t: Token, direction: "up" | "down" | "front") => setPending({ kind: "move", token: t, direction });
  const confirmOverride = async (reason: string) => {
    if (!pending) return;
    if (pending.kind === "status") return onStatus(pending.token, pending.status, reason);
    try {
      await api.post(`/tokens/${pending.token.id}/move`, { direction: pending.direction, reason });
      toast.success("Queue order updated and logged");
      setPending(null);
      refresh();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const callNext = async () => {
    setCalling(true);
    try {
      const { data: t } = await api.post(`/queue/${current}/call-next`);
      toast.success(`Called ${t.token_no}`, { description: t.phone ? "SMS + WhatsApp sent (mock)." : "No phone on file." });
      refresh();
    } catch (e) { toast.error(errMsg(e)); } finally { setCalling(false); }
  };

  if (me?.role === "doctor" && !me.doctor_id) return <ErrorBox message="Your account is not linked to a doctor profile yet. Ask an admin to link it." />;

  return (
    <div>
      <PageHeader
        title={me?.role === "doctor" ? "My OPD queue" : "Queueless OPD board"}
        image="/images/reception.jpg"
        subtitle="Online bookings and walk-ins in one doctor-specific queue. Auto-refreshes every 5 seconds."
        tags={<><Tag kind="demo">DEMO DATA</Tag><Tag kind="mock">MOCK SMS/WHATSAPP</Tag></>}
        action={<>
          <Button variant="outline" asChild data-testid="open-display-btn"><a href="/display" target="_blank" rel="noreferrer"><Monitor className="mr-2 h-4 w-4" /> TV display</a></Button>
          <Button variant="outline" data-testid="call-next-btn" onClick={callNext} disabled={calling || !current}>{calling ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Megaphone className="mr-2 h-4 w-4" />} Call next</Button>
          {me?.role !== "doctor" && <Button data-testid="register-walkin-btn" onClick={() => setWalkin(true)}><UserPlus className="mr-2 h-4 w-4" /> Register walk-in</Button>}
        </>}
      />
      {visible.length > 1 && (
        <div className="mb-5 flex gap-2 overflow-x-auto pb-1" data-testid="doctor-tabs">
          {visible.map((d) => (
            <button key={d.id} data-testid={`doctor-tab-${d.id}`} onClick={() => setDoctorId(d.id)}
              className={cn("shrink-0 rounded-lg border px-4 py-2 text-left", d.id === current ? "border-emerald-600 bg-emerald-50" : "border-slate-200 bg-white hover:bg-slate-50")}>
              <div className="text-sm font-semibold text-slate-900">{d.name}</div>
              <div className="text-xs text-slate-500">{d.department} · {d.waiting} waiting</div>
            </button>
          ))}
        </div>
      )}
      {isLoading && <Loading />}
      {error && <ErrorBox message={errMsg(error)} />}
      {data && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0 space-y-5">
            <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-5 sm:divide-y-0">
              <Stat label="Registered" value={data.stats.total} testId="stat-total" />
              <Stat label="Waiting" value={data.stats.waiting} testId="stat-waiting" />
              <Stat label="In chamber" value={data.stats.serving} testId="stat-serving" />
              <Stat label="Done" value={data.stats.done} testId="stat-done" />
              <Stat label="Est. wait (new)" value={`${data.stats.est_wait_min}m`} testId="stat-eta" />
            </div>
            <Panel title={`${data.doctor.name} · ${data.doctor.room}`} right={<span className="text-xs text-slate-500">~{data.doctor.avg_consult_min} min per patient</span>}>
              <QueueTable tokens={data.tokens} canConsult={me?.role === "doctor" || me?.role === "admin"} onStatus={onStatus} onMove={onMove} />
            </Panel>
          </div>
          <Panel title="Patient alerts" right={<Tag kind="mock">MOCK</Tag>} testId="alerts-panel"><AlertFeed doctorId={current} /></Panel>
        </div>
      )}
      <WalkinDialog open={walkin} onOpenChange={setWalkin} doctors={doctors ?? []} defaultDoctor={current} />
      <ReasonDialog pending={pending} onClose={() => setPending(null)} onConfirm={confirmOverride} />
    </div>
  );
}
