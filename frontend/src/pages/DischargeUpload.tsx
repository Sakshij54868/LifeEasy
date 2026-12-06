import React, { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileText, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader, Panel, SafetyNote, Tag } from "@/components/common";
import { errMsg, useApi, useMe } from "@/lib/api";
import { METHOD_LABEL } from "@/pages/DischargeList";

export default function DischargeUpload() {
  const api = useApi();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: me } = useMe();
  const isPatient = me?.role === "patient";
  const fileRef = useRef<HTMLInputElement>(null);
  const [extract, setExtract] = useState<{ method: string; text: string; note: string; file_name: string } | null>(null);
  const [patient, setPatient] = useState({ name: "", email: "" });
  const [busy, setBusy] = useState("");

  const onFile = async (file?: File) => {
    if (!file) return;
    setBusy("extract");
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post("/discharges/extract", fd);
      setExtract({ ...data, file_name: file.name });
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  const loadSample = async () => {
    setBusy("sample");
    try {
      const { data } = await api.get("/discharges/sample");
      setExtract({ ...data, file_name: "sample_discharge_demo.txt" });
      if (!isPatient) setPatient((p) => ({ name: p.name || "Rohan Verma", email: p.email || "rohan.patient+clerk_test@example.com" }));
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };
  const save = async () => {
    if (!extract) return;
    setBusy("save");
    try {
      const { data } = await api.post("/discharges", {
        patient_name: patient.name, patient_email: patient.email, text: extract.text, file_name: extract.file_name, ocr_method: extract.method,
      });
      toast.success("Simple summary ready");
      qc.invalidateQueries({ queryKey: ["discharges"] });
      navigate(`/discharges/${data.id}`);
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(""); }
  };

  return (
    <div>
      <PageHeader title={isPatient ? "Upload my discharge report" : "Upload discharge document"} subtitle="Extract the text, check it against the paper, then get a simple summary in English, Hindi and Marathi."
        tags={<><Tag kind="ai">AI OCR & SUMMARY</Tag><Tag kind="demo">CHECK WITH YOUR DOCTOR</Tag></>} />
      <div className="grid gap-5 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-5">
          <Panel title="1. Document">
            <div
              data-testid="discharge-dropzone"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files?.[0]); }}
              className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center"
            >
              <Upload className="h-6 w-6 text-slate-400" />
              <p className="text-sm text-slate-700">Drop a PDF or image here</p>
              <input ref={fileRef} type="file" accept=".pdf,image/*" className="hidden" data-testid="discharge-file-input" onChange={(e) => onFile(e.target.files?.[0])} />
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="outline" data-testid="choose-file-btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>
                  {busy === "extract" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {busy === "extract" ? "Reading document…" : "Choose file"}
                </Button>
                <Button variant="ghost" data-testid="load-sample-btn" disabled={!!busy} onClick={loadSample}><FileText className="mr-2 h-4 w-4" /> Use sample discharge</Button>
              </div>
            </div>
            {extract && <p className="mt-3 text-xs text-slate-600" data-testid="extract-note"><Tag kind={extract.method === "mock-ocr" ? "mock" : "demo"}>{METHOD_LABEL[extract.method]}</Tag> {extract.note}</p>}
          </Panel>
          {!isPatient && <Panel title="2. Patient">
            <div className="space-y-3">
              <div className="space-y-1.5"><Label htmlFor="d-name">Patient name</Label><Input id="d-name" data-testid="discharge-patient-name" value={patient.name} onChange={(e) => setPatient({ ...patient, name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="d-email">Patient account email</Label><Input id="d-email" data-testid="discharge-patient-email" type="email" value={patient.email} onChange={(e) => setPatient({ ...patient, email: e.target.value })} />
                <p className="text-xs text-slate-500">The patient sees this summary when signed in with this email.</p></div>
            </div>
          </Panel>}
        </div>
        <Panel title={isPatient ? "2. Extracted text (check & correct)" : "3. Extracted text (check & correct)"}>
          <Textarea data-testid="discharge-text" rows={18} className="font-[inherit] text-sm" placeholder="Extracted text appears here. You can also type or paste it."
            value={extract?.text ?? ""} onChange={(e) => setExtract({ method: extract?.method === "mock-ocr" || !extract ? "typed" : extract.method, note: extract?.note ?? "", file_name: extract?.file_name ?? "", text: e.target.value })} />
          <div className="mt-4 space-y-3">
            <SafetyNote>The summary only rephrases lines found in this text, and every point links back to its source line. Please verify against the original document.</SafetyNote>
            <Button data-testid="create-summary-btn" disabled={!extract?.text || (!isPatient && (!patient.name || !patient.email)) || !!busy} onClick={save}>
              {busy === "save" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} {busy === "save" ? "Creating simple summary…" : "Create simple summary"}
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
