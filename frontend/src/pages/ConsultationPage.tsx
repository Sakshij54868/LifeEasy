import React, { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2, Mic, Sparkles, Square, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ErrorBox, Loading, PageHeader, Panel, SafetyNote, Tag } from "@/components/common";
import { errMsg, useApi } from "@/lib/api";
import type { Consultation, Notes } from "@/types";

const LANGS = [{ k: "en", label: "English" }, { k: "hi", label: "हिन्दी" }, { k: "mr", label: "मराठी" }] as const;

function ConsentStep({ c, onUpdate }: { c: Consultation; onUpdate: (c: Consultation) => void }) {
  const api = useApi();
  const [checked, setChecked] = useState(false);
  const [method, setMethod] = useState("verbal");
  const submit = async (given: boolean) => {
    try { onUpdate((await api.post(`/consultations/${c.id}/consent`, { given, method })).data); } catch (e) { toast.error(errMsg(e)); }
  };
  if (c.consent.given) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2" data-testid="consent-given">
        <span className="flex items-center gap-2 text-sm text-emerald-800"><CheckCircle2 className="h-4 w-4" /> {c.consent.method} consent recorded by {c.consent.recorded_by}</span>
        {c.notes_status !== "approved" && <Button size="sm" variant="ghost" data-testid="withdraw-consent-btn" onClick={() => submit(false)}>Withdraw</Button>}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <label className="flex items-start gap-3 text-sm">
        <Checkbox data-testid="consent-checkbox" checked={checked} onCheckedChange={(v) => setChecked(!!v)} className="mt-0.5" />
        <span>I have explained that this consultation will be recorded and transcribed, and the patient (or guardian) agrees.</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={method} onValueChange={setMethod}>
          <SelectTrigger className="w-36" data-testid="consent-method-select"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="verbal">Verbal</SelectItem><SelectItem value="written">Written</SelectItem></SelectContent>
        </Select>
        <Button data-testid="record-consent-btn" disabled={!checked} onClick={() => submit(true)}>Record consent</Button>
      </div>
    </div>
  );
}

function RecordStep({ c, onUpdate }: { c: Consultation; onUpdate: (c: Consultation) => void }) {
  const api = useApi();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const rec = useRef<{ mr?: MediaRecorder; chunks: Blob[]; stream?: MediaStream; source: "microphone" | "demo" }>({ chunks: [], source: "demo" });

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const upload = async (source: "microphone" | "demo", duration: number, blob?: Blob) => {
    setBusy(true);
    const fd = new FormData();
    fd.append("source", source);
    fd.append("duration_sec", String(duration));
    if (blob) fd.append("file", blob, blob.type.includes("mp4") ? "consultation.mp4" : blob.type.includes("ogg") ? "consultation.ogg" : "consultation.webm");
    try {
      onUpdate((await api.post(`/consultations/${c.id}/recording`, fd)).data);
      toast.success(source === "microphone" ? "Transcript ready from your recording" : "Demo transcript loaded");
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  const start = async () => {
    setSeconds(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      rec.current = { mr, stream, chunks: [], source: "microphone" };
      mr.ondataavailable = (e) => { if (e.data.size) rec.current.chunks.push(e.data); };
      mr.start(1000);
      setRecording(true);
    } catch {
      toast.error("Microphone is blocked or unavailable. Allow microphone access in your browser, or use demo audio.");
    }
  };

  const stop = () => {
    setRecording(false);
    const { mr, stream } = rec.current;
    const dur = Math.max(seconds, 1);
    if (!mr || mr.state === "inactive") return;
    mr.onstop = () => {
      stream?.getTracks().forEach((t) => t.stop());
      const blob = new Blob(rec.current.chunks, { type: mr.mimeType || "audio/webm" });
      if (blob.size < 1000) return toast.error("Recording was empty. Please try again and speak clearly.");
      upload("microphone", dur, blob);
    };
    mr.stop();
  };

  const disabled = !c.consent.given || c.notes_status === "approved";
  return (
    <div className="flex flex-wrap items-center gap-3">
      {!recording ? (
        <Button data-testid="start-recording-btn" disabled={disabled || busy} onClick={start} className="bg-red-700 hover:bg-red-800"><Mic className="mr-2 h-4 w-4" /> Start recording</Button>
      ) : (
        <Button data-testid="stop-recording-btn" onClick={stop} variant="outline" className="rec-pulse border-red-300 text-red-800"><Square className="mr-2 h-4 w-4 fill-current" /> Stop · {seconds}s</Button>
      )}
      <Button variant="outline" data-testid="use-demo-audio-btn" disabled={disabled || busy || recording} onClick={() => upload("demo", 95)}>Use demo audio</Button>
      {busy && <span className="flex items-center gap-1.5 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Transcribing your recording…</span>}
      {!c.consent.given && <span className="text-xs text-slate-500">Recording unlocks after consent.</span>}
      {c.recording && <span className="text-xs text-slate-500" data-testid="recording-info">Last recording: {c.recording.duration_sec}s · {c.recording.source === "microphone" ? "your voice" : "demo audio"} · speech-to-text: {c.recording.stt_provider === "mock" ? "demo" : "Whisper (live)"}{(c.transcript as any).language ? ` · spoken language: ${(c.transcript as any).language}` : ""}</span>}
    </div>
  );
}

function TranscriptStep({ c, onUpdate }: { c: Consultation; onUpdate: (c: Consultation) => void }) {
  const api = useApi();
  const [busy, setBusy] = useState("");
  const translate = async (lang: string) => {
    setBusy(lang);
    try { onUpdate((await api.post(`/consultations/${c.id}/translate/${lang}`)).data); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  if (!c.transcript.en) return <p className="text-sm text-slate-500" data-testid="transcript-empty">No transcript yet. Record the consultation first.</p>;
  return (
    <Tabs defaultValue="en">
      <TabsList>{LANGS.map((l) => <TabsTrigger key={l.k} value={l.k} data-testid={`transcript-tab-${l.k}`}>{l.label}</TabsTrigger>)}</TabsList>
      {LANGS.map((l) => (
        <TabsContent key={l.k} value={l.k} data-testid={`transcript-${l.k}`}>
          {c.transcript[l.k] ? (
            <ol className="space-y-2 text-sm leading-relaxed">
              {c.transcript[l.k].map((line: string, i: number) => {
                const [who, ...rest] = line.split(":");
                return <li key={i}><b className="text-slate-900">{who}:</b> <span className="text-slate-700">{rest.join(":")}</span></li>;
              })}
            </ol>
          ) : (
            <Button variant="outline" data-testid={`translate-${l.k}-btn`} disabled={!!busy} onClick={() => translate(l.k)}>
              {busy === l.k && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Translate to {l.label}
            </Button>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}

const FIELDS: { k: keyof Notes; label: string }[] = [
  { k: "chief_complaint", label: "Chief complaint" }, { k: "history", label: "History" }, { k: "examination", label: "Examination" },
  { k: "diagnosis", label: "Diagnosis" }, { k: "plan", label: "Plan & advice" },
];

function NotesStep({ c, onUpdate }: { c: Consultation; onUpdate: (c: Consultation) => void }) {
  const api = useApi();
  const qc = useQueryClient();
  const [notes, setNotes] = useState<Notes | null>(c.notes);
  const [busy, setBusy] = useState("");
  useEffect(() => { setNotes(c.notes); }, [c.notes]);
  const approved = c.notes_status === "approved";
  const run = async (kind: string, fn: () => Promise<any>, ok: string) => {
    setBusy(kind);
    try { onUpdate((await fn()).data); toast.success(ok); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  if (!notes) {
    return (
      <Button data-testid="generate-draft-btn" disabled={!c.transcript.en || !!busy} onClick={() => run("draft", () => api.post(`/consultations/${c.id}/draft`), "AI draft created - please review")}>
        {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />} Generate AI draft notes
      </Button>
    );
  }
  const payload = () => ({ ...notes, prescriptions: notes.prescriptions.filter((p) => p.trim()) });
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.k} className={f.k === "plan" ? "space-y-1.5 md:col-span-2" : "space-y-1.5"}>
            <Label htmlFor={`n-${f.k}`}>{f.label}</Label>
            <Textarea id={`n-${f.k}`} data-testid={`notes-${f.k}`} disabled={approved} rows={2} value={notes[f.k] as string}
              onChange={(e) => setNotes({ ...notes, [f.k]: e.target.value })} />
          </div>
        ))}
        <div className="space-y-1.5 md:col-span-2">
          <Label htmlFor="n-rx">Prescriptions (one per line)</Label>
          <Textarea id="n-rx" data-testid="notes-prescriptions" disabled={approved} rows={3} value={notes.prescriptions.join("\n")}
            onChange={(e) => setNotes({ ...notes, prescriptions: e.target.value.split("\n") })} />
        </div>
      </div>
      {approved ? (
        <div className="flex items-center gap-2 rounded-md bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800" data-testid="notes-approved">
          <CheckCircle2 className="h-4 w-4" /> Approved by {c.approved_by}. Token marked done and notes shared with the patient.
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" data-testid="save-draft-btn" disabled={!!busy} onClick={() => run("save", () => api.put(`/consultations/${c.id}/notes`, payload()), "Draft saved")}>
            {busy === "save" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save draft
          </Button>
          <Button data-testid="approve-notes-btn" disabled={!!busy} onClick={() => run("approve", async () => { const r = await api.post(`/consultations/${c.id}/approve`, payload()); qc.invalidateQueries({ queryKey: ["queue"] }); return r; }, "Notes approved and saved")}>
            {busy === "approve" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Approve & save notes
          </Button>
        </div>
      )}
    </div>
  );
}

export default function ConsultationPage() {
  const { tokenId } = useParams();
  const api = useApi();
  const [c, setC] = useState<Consultation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.post(`/consultations/start/${tokenId}`).then((r) => setC(r.data)).catch((e) => setError(errMsg(e)));
  }, [tokenId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <ErrorBox message={error} />;
  if (!c) return <Loading />;
  const step = (n: number, title: string, right?: React.ReactNode) => <span className="flex items-center gap-2"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs text-white">{n}</span>{title}{right}</span>;
  return (
    <div>
      <PageHeader
        title={`${c.patient_name}`}
        image="/images/doctor.jpg"
        subtitle={`Token ${c.token_no}${c.age ? ` · ${c.age} years` : ""} · Reason: ${c.reason || "not given"}`}
        tags={<><Tag kind={c.recording?.stt_provider === "whisper-1" ? "ok" : "mock"}>{c.recording?.stt_provider === "whisper-1" ? "LIVE SPEECH-TO-TEXT" : "DEMO AUDIO = SAMPLE TRANSCRIPT"}</Tag>{c.notes_status === "approved" ? <Tag kind="ok" testId="notes-status-tag">APPROVED</Tag> : c.notes_status === "draft" ? <Tag kind="ai" testId="notes-status-tag">AI DRAFT</Tag> : null}</>}
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Panel title={step(1, "Recording consent")} testId="consent-panel"><ConsentStep c={c} onUpdate={setC} /></Panel>
          <Panel title={step(2, "Record consultation")} testId="record-panel"><RecordStep c={c} onUpdate={setC} /></Panel>
          <Panel title={step(3, "Transcript & translation")} testId="transcript-panel"><TranscriptStep c={c} onUpdate={setC} /></Panel>
        </div>
        <Panel title={step(4, "Clinical notes", <Sparkles className="h-4 w-4 text-amber-600" />)} testId="notes-panel">
          {c.notes_status !== "approved" && <div className="mb-4"><SafetyNote>AI draft generated from the transcript. It may be wrong or incomplete. Only a registered medical practitioner can approve these notes.</SafetyNote></div>}
          <NotesStep c={c} onUpdate={setC} />
        </Panel>
      </div>
    </div>
  );
}
