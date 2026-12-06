import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, ErrorBox, Loading, PageHeader, Tag } from "@/components/common";
import { errMsg, useGet, useMe } from "@/lib/api";
import { time } from "@/lib/format";
import type { Discharge } from "@/types";

export const METHOD_LABEL: Record<string, string> = {
  "pdf-text": "PDF text", "mock-ocr": "MOCK OCR", "ai-ocr": "AI OCR", sample: "Sample", typed: "Typed",
};

export default function DischargeList() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const { data, isLoading, error } = useGet<Discharge[]>(["discharges"], "/discharges");
  const staff = me && me.role !== "patient";
  return (
    <div>
      <PageHeader
        title={staff ? "Discharge decoder" : "My discharge summaries"}
        image="/images/chart.jpg"
        subtitle={staff ? "Upload a discharge document; patients read a simplified, multilingual version linked to the source lines." : "Upload your discharge report (PDF or photo) and read it in simple English, Hindi or Marathi."}
        tags={<><Tag kind="demo">DEMO DATA</Tag><Tag kind="ai">AI SUMMARY · CHECK WITH DOCTOR</Tag></>}
        action={<Button data-testid="upload-discharge-btn" onClick={() => navigate("/discharges/new")}><FileUp className="mr-2 h-4 w-4" /> {staff ? "Upload discharge" : "Upload my report"}</Button>}
      />
      {isLoading && <Loading />}
      {error && <ErrorBox message={errMsg(error)} />}
      {data && data.length === 0 && <Empty title="No discharge summaries yet" hint={staff ? "Upload a PDF or image to create one." : "Upload your discharge report, or wait for the hospital to add it."} testId="discharge-empty" />}
      {data && data.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" data-testid="discharge-list">
          {data.map((d) => (
            <Link key={d.id} to={`/discharges/${d.id}`} data-testid={`discharge-card-${d.id}`} className="rounded-lg border border-slate-200 bg-white p-4 hover:border-emerald-600">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-slate-900">{d.patient_name}</div>
                <Tag kind={d.ocr_method === "mock-ocr" ? "mock" : "demo"}>{METHOD_LABEL[d.ocr_method] || d.ocr_method}</Tag>
              </div>
              <div className="mt-1 truncate text-xs text-slate-500">{d.file_name || "Typed text"}</div>
              <div className="mt-3 text-xs text-slate-500">Uploaded {time(d.created_at)} by {d.uploaded_by_name}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
