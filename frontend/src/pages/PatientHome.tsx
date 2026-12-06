import React, { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BellRing, CalendarPlus, Clock, Loader2, MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBox, Loading, PageHeader, Panel, StatusBadge, Tag } from "@/components/common";
import { errMsg, useApi, useGet, useMe } from "@/lib/api";
import { nextDays, time } from "@/lib/format";
import type { Consultation, Doctor, Notification, Token } from "@/types";

const STATUS_HINT: Record<string, string> = {
  waiting: "You're in the queue. We'll alert you on SMS and WhatsApp when your turn is near.",
  near_turn: "Your turn is near. Please come and wait close to the chamber.",
  called: "It's your turn now. Please go to the chamber.",
  in_consultation: "You are with the doctor.",
  done: "Consultation complete. Approved visit notes appear below.",
  no_show: "Marked as no-show. Please contact reception.",
  cancelled: "This token was cancelled.",
};

function TokenPass({ t, onCancel }: { t: Token; onCancel: (t: Token) => void }) {
  const live = ["waiting", "near_turn"].includes(t.status);
  return (
    <div data-testid={`token-pass-${t.token_no}`} className="token-pass rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{t.doctor?.department} · {t.date} {t.slot ? `· ${t.slot}` : ""}</span>
        <div className="flex gap-1.5"><Tag kind={t.source === "online" ? "info" : "demo"}>{t.source === "online" ? "Online" : "Walk-in"}</Tag><StatusBadge status={t.status} testId="token-status" /></div>
      </div>
      <div data-testid="token-number" className="mt-3 text-5xl font-semibold tabular-nums tracking-tight text-slate-900">{t.token_no}</div>
      <div className="mt-1 flex items-center gap-1.5 text-sm text-slate-600"><MapPin className="h-4 w-4" /> {t.doctor?.name} · {t.doctor?.room}</div>
      <div className="my-5 border-t border-dashed border-slate-300" />
      <div className="grid grid-cols-3 gap-3">
        <div><div className="text-xs text-slate-500">Ahead of you</div><div data-testid="token-ahead" className="text-2xl font-semibold tabular-nums">{live ? t.ahead : "–"}</div></div>
        <div><div className="text-xs text-slate-500">Est. wait</div><div data-testid="token-eta" className="text-2xl font-semibold tabular-nums">{live ? `${t.eta_min} min` : "–"}</div></div>
        <div><div className="text-xs text-slate-500">Now serving</div><div data-testid="token-now-serving" className="text-lg font-semibold tabular-nums">{t.now_serving || "–"}</div></div>
      </div>
      <div className={`mt-5 rounded-md px-3 py-2.5 text-sm ${t.status === "called" ? "bg-emerald-700 text-white" : t.status === "near_turn" ? "bg-blue-50 text-blue-900" : "bg-slate-50 text-slate-700"}`} data-testid="token-status-hint">
        {STATUS_HINT[t.status]}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-slate-500"><BellRing className="h-3.5 w-3.5" /> {t.phone ? `Alerts to ${t.phone} (SMS + WhatsApp, mock)` : "No phone number - alerts off"}</span>
        {live && <Button variant="outline" size="sm" data-testid={`cancel-token-${t.token_no}`} onClick={() => onCancel(t)}>Cancel token</Button>}
      </div>
    </div>
  );
}

function BookDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data: doctors } = useGet<Doctor[]>(["doctors"], "/doctors", { enabled: open });
  const days = nextDays(7);
  const [form, setForm] = useState({ doctor_id: "", date: days[0].value, slot: "Morning", reason: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.doctor_id) return toast.error("Please choose a doctor");
    setBusy(true);
    try {
      const { data } = await api.post("/appointments", { ...form, phone: form.phone || me?.phone || "" });
      toast.success(`Token ${data.token_no} booked`, { description: "Confirmation sent by SMS + WhatsApp (mock)." });
      qc.invalidateQueries({ queryKey: ["my-tokens"] });
      qc.invalidateQueries({ queryKey: ["my-alerts"] });
      qc.invalidateQueries({ queryKey: ["me"] });
      onOpenChange(false);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="book-dialog" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Book an appointment</DialogTitle>
          <DialogDescription>You'll get a token in the doctor's queue, shared with walk-in patients.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Doctor</Label>
            <Select value={form.doctor_id} onValueChange={(v) => set("doctor_id", v)}>
              <SelectTrigger data-testid="book-doctor-select"><SelectValue placeholder="Choose a doctor" /></SelectTrigger>
              <SelectContent>
                {doctors?.map((d) => (
                  <SelectItem key={d.id} value={d.id} data-testid={`book-doctor-${d.id}`}>
                    {d.name} · {d.department} · {d.waiting} waiting
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Select value={form.date} onValueChange={(v) => set("date", v)}>
                <SelectTrigger data-testid="book-date-select"><SelectValue /></SelectTrigger>
                <SelectContent>{days.map((d) => <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Preferred time</Label>
              <Select value={form.slot} onValueChange={(v) => set("slot", v)}>
                <SelectTrigger data-testid="book-slot-select"><SelectValue /></SelectTrigger>
                <SelectContent>{["Morning", "Afternoon", "Evening"].map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="book-phone">Mobile number for SMS/WhatsApp alerts</Label>
            <Input id="book-phone" data-testid="book-phone-input" placeholder={me?.phone || "+91 98xxx xxxxx"} value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="book-reason">Reason for visit</Label>
            <Textarea id="book-reason" data-testid="book-reason-input" placeholder="e.g. Fever and cough for 3 days" value={form.reason} onChange={(e) => set("reason", e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
          <Button data-testid="book-submit-btn" onClick={submit} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Confirm booking
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function VisitNotes() {
  const { data } = useGet<Consultation[]>(["my-consultations"], "/my/consultations");
  if (!data?.length) return <Empty title="No approved visit notes yet" hint="Notes appear here after your doctor reviews and approves them." testId="visit-notes-empty" />;
  return (
    <div className="space-y-3" data-testid="visit-notes-list">
      {data.map((c) => (
        <div key={c.id} className="rounded-md border border-slate-200 p-3 text-sm">
          <div className="flex items-center justify-between"><b>{c.token_no}</b><Tag kind="ok">Approved by {c.approved_by}</Tag></div>
          <p className="mt-2"><span className="text-slate-500">Diagnosis:</span> {c.notes?.diagnosis}</p>
          <p><span className="text-slate-500">Plan:</span> {c.notes?.plan}</p>
          {c.notes?.prescriptions.map((p) => <p key={p} className="text-slate-700">• {p}</p>)}
        </div>
      ))}
    </div>
  );
}

function MyAlerts() {
  const { data } = useGet<Notification[]>(["my-alerts"], "/notifications", { refetchInterval: 8000 });
  if (!data?.length) return <Empty title="No alerts yet" hint="Booking confirmations and near-turn alerts will show here." testId="my-alerts-empty" />;
  return (
    <ul className="space-y-2" data-testid="my-alerts-list">
      {data.slice(0, 8).map((n) => (
        <li key={n.id} className="rounded-md border border-slate-200 p-3 text-sm">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
            <span className="font-semibold uppercase text-slate-700">{n.channel}</span><span>{time(n.created_at)}</span>
          </div>
          {n.message}
        </li>
      ))}
    </ul>
  );
}

export default function PatientHome() {
  const api = useApi();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: tokens, isLoading, error } = useGet<Token[]>(["my-tokens"], "/my/tokens", { refetchInterval: 5000 });

  const cancel = async (t: Token) => {
    if (!window.confirm(`Cancel token ${t.token_no}?`)) return;
    try {
      await api.post(`/my/tokens/${t.id}/cancel`);
      toast.success("Token cancelled");
      qc.invalidateQueries({ queryKey: ["my-tokens"] });
      qc.invalidateQueries({ queryKey: ["my-alerts"] });
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const active = tokens?.filter((t) => !["done", "cancelled", "no_show"].includes(t.status)) ?? [];
  const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const past = tokens?.filter((t) => t.date === todayIso && ["done", "cancelled", "no_show"].includes(t.status)) ?? [];

  return (
    <div>
      <PageHeader
        title="My queue token"
        image="/images/ward.jpg"
        subtitle="Track your place in the doctor's queue. This page refreshes every few seconds."
        tags={<><Tag kind="demo">DEMO DATA</Tag><Tag kind="mock">MOCK SMS/WHATSAPP</Tag></>}
        action={<Button data-testid="book-appointment-btn" onClick={() => setOpen(true)}><CalendarPlus className="mr-2 h-4 w-4" /> Book appointment</Button>}
      />
      {isLoading && <Loading />}
      {error && <ErrorBox message={errMsg(error)} />}
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-5">
          {tokens && active.length === 0 && (
            <Empty title="You have no active token" hint="Book an appointment to join a doctor's queue." testId="no-active-token" />
          )}
          {active.map((t) => <TokenPass key={t.id} t={t} onCancel={cancel} />)}
          {past.length > 0 && (
            <Panel title="Earlier today">
              <ul className="divide-y divide-slate-100">
                {past.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                    <span><b className="tabular-nums">{t.token_no}</b> · {t.doctor?.name}</span><StatusBadge status={t.status} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
        <div className="space-y-5">
          <Panel title={<span className="flex items-center gap-2"><Clock className="h-4 w-4" /> My alerts</span>} right={<Tag kind="mock">MOCK</Tag>}><MyAlerts /></Panel>
          <Panel title={<span className="flex items-center gap-2"><Users className="h-4 w-4" /> Visit notes</span>}><VisitNotes /></Panel>
        </div>
      </div>
      <BookDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
