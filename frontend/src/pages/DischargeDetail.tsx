import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Download, Pill } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorBox, Loading, PageHeader, Panel, SafetyNote, Tag } from "@/components/common";
import { errMsg, useGet } from "@/lib/api";
import { downloadText, time } from "@/lib/format";
import { cn } from "@/lib/utils";
import { METHOD_LABEL } from "@/pages/DischargeList";
import type { Discharge, SummarySection } from "@/types";

type Lang = "en" | "hi" | "mr";
const LANGS: { k: Lang; label: string }[] = [{ k: "en", label: "English" }, { k: "hi", label: "हिन्दी" }, { k: "mr", label: "मराठी" }];

const toText = (d: Discharge, sections: SummarySection[]) =>
  [`Life Easy - simplified discharge summary (demo)`, `Patient: ${d.patient_name}`, "",
    ...sections.flatMap((s) => [s.title.toUpperCase(), ...s.items.map((i) => `- ${i.text}  [source line ${i.source_line}]`), ""]),
    "This simplified version is for understanding only. Follow your doctor's written advice."].join("\n");

export default function DischargeDetail() {
  const { id } = useParams();
  const { data: d, isLoading, error } = useGet<Discharge>(["discharge", id], `/discharges/${id}`);
  const [lang, setLang] = useState<Lang>("en");
  const [hl, setHl] = useState<number | null>(null);
  if (isLoading) return <Loading />;
  if (error || !d) return <ErrorBox message={errMsg(error)} />;
  const sections = d.summary?.[lang] ?? [];
  const lines = (d.ocr_text ?? "").split("\n");
  return (
    <div>
      <Link to="/discharges" className="mb-3 inline-flex items-center text-sm text-slate-600 hover:text-slate-900"><ArrowLeft className="mr-1 h-4 w-4" /> All summaries</Link>
      <PageHeader title={d.patient_name} subtitle={`${d.file_name || "Typed text"} · uploaded ${time(d.created_at)}`}
        tags={<><Tag kind={d.ocr_method === "mock-ocr" ? "mock" : "demo"}>{METHOD_LABEL[d.ocr_method]}</Tag><Tag kind="mock">MOCK TRANSLATION</Tag><Tag kind="demo">DEMO DATA</Tag></>}
        action={<Button variant="outline" data-testid="download-summary-btn" onClick={() => downloadText(`discharge_${d.patient_name.replace(/[^a-z0-9]+/gi, "_")}_${lang}.txt`, toText(d, sections))}><Download className="mr-2 h-4 w-4" /> Download</Button>} />
      <Tabs value={lang} onValueChange={(v) => setLang(v as Lang)} className="mb-5">
        <TabsList>{LANGS.map((l) => <TabsTrigger key={l.k} value={l.k} data-testid={`summary-lang-${l.k}`}>{l.label}</TabsTrigger>)}</TabsList>
      </Tabs>
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4" data-testid="summary-sections">
          {sections.map((s) => (
            <section key={s.key} data-testid={`summary-section-${s.key}`} className={cn("rounded-lg border bg-white p-4", s.key === "warning" ? "border-red-300 bg-red-50" : "border-slate-200")}>
              <h2 className={cn("mb-2 flex items-center gap-2 text-base font-semibold", s.key === "warning" ? "text-red-800" : "text-slate-900")}>
                {s.key === "warning" && <AlertTriangle className="h-4 w-4" />}{s.title}
              </h2>
              <ul className="space-y-2">
                {s.items.map((i) => (
                  <li key={i.source_line} className="flex items-start justify-between gap-3 text-[15px] leading-relaxed" onMouseEnter={() => setHl(i.source_line)} onMouseLeave={() => setHl(null)}>
                    <span>{i.text}</span>
                    <button className="shrink-0 rounded border border-slate-200 bg-white px-1.5 text-[11px] text-slate-500 hover:border-emerald-600" data-testid={`source-ref-${i.source_line}`} onClick={() => setHl(i.source_line)}>line {i.source_line}</button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <SafetyNote testId="discharge-disclaimer">This simplified version is generated from the uploaded document for easier understanding (mock mode). Medical terms may stay in English. Always follow your doctor's written instructions and call the hospital if unsure.</SafetyNote>
        </div>
        <div className="space-y-5">
          {!!d.medicine_queries?.length && (
            <Panel title={<span className="flex items-center gap-2"><Pill className="h-4 w-4" /> Compare medicine prices</span>}>
              <div className="flex flex-wrap gap-2" data-testid="discharge-medicine-links">
                {d.medicine_queries.map((q) => (
                  <Button key={q} asChild size="sm" variant="outline"><Link to={`/medicines?q=${encodeURIComponent(q)}`}>{q}</Link></Button>
                ))}
              </div>
            </Panel>
          )}
          <Panel title="Source document text">
            <ol className="max-h-[520px] overflow-auto text-xs leading-relaxed" data-testid="source-text">
              {lines.map((l, idx) => (
                <li key={idx} className={cn("flex gap-3 rounded px-1 py-0.5", hl === idx + 1 && "bg-amber-100")}>
                  <span className="w-6 shrink-0 text-right tabular-nums text-slate-400">{idx + 1}</span><span className="text-slate-700">{l}</span>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
