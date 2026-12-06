import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, Camera, CircleHelp, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, ErrorBox, PageHeader, Panel, SafetyNote, Tag } from "@/components/common";
import { errMsg, useApi } from "@/lib/api";
import { inr } from "@/lib/format";
import type { Medicine } from "@/types";

type Result = { query: string; match: Medicine | null; equivalents: Medicine[]; not_equivalent: Medicine[] };
const QUICK = ["Dolo 650", "Augmentin 625", "Pantocid 40", "Glycomet SR 500", "Telma 40"];

const Verify = ({ v }: { v: Medicine["verification"] }) =>
  v === "verified_demo" ? <Tag kind="ok"><BadgeCheck className="mr-1 h-3 w-3" /> Verified (demo source)</Tag>
    : v === "listed_demo" ? <Tag kind="info">Listed (demo)</Tag>
      : <Tag kind="ai"><CircleHelp className="mr-1 h-3 w-3" /> Unverified</Tag>;

function ResultView({ r }: { r: Result }) {
  if (!r.match) return <Empty title={`No match for "${r.query}"`} hint="Try the brand name or the ingredient (salt) name, e.g. Paracetamol." testId="compare-no-match" />;
  const cheapest = r.equivalents[0];
  const priciest = r.equivalents[r.equivalents.length - 1];
  const saving = priciest.unit_price > 0 ? Math.round((1 - cheapest.unit_price / priciest.unit_price) * 100) : 0;
  return (
    <div className="space-y-5" data-testid="compare-result">
      <div className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
        {[["Ingredient", r.match.ingredient], ["Strength", r.match.strength], ["Form", r.match.form], ["Release", r.match.release]].map(([k, v]) => (
          <div key={k} className="bg-white px-4 py-3"><div className="text-xs text-slate-500">{k}</div><div className="mt-0.5 font-semibold text-slate-900">{v}</div></div>
        ))}
      </div>
      {r.equivalents.length > 1 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" data-testid="savings-banner">
          <span className="rounded-full bg-emerald-700 px-3 py-1 text-sm font-semibold text-white">Save up to {saving}%</span>
          <span><b>{cheapest.brand}</b> costs {inr(cheapest.unit_price)} per unit vs {inr(priciest.unit_price)} for {priciest.brand}.</span>
        </div>
      )}
      <Panel title="Same ingredient, strength, form and release">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm" data-testid="equivalents-table">
            <thead className="bg-slate-100 text-left text-xs font-medium text-slate-600">
              <tr><th className="px-3 py-2.5">Medicine</th><th className="px-3 py-2.5">Seller</th><th className="px-3 py-2.5 text-right">Pack</th><th className="px-3 py-2.5 text-right">Price</th><th className="px-3 py-2.5 text-right">Per unit</th><th className="px-3 py-2.5">Verification</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {r.equivalents.map((m, i) => (
                <tr key={m.id} data-testid={`equiv-row-${i}`} className={i === 0 ? "bg-emerald-50/50" : ""}>
                  <td className="px-3 py-2.5"><div className="font-medium text-slate-900">{m.brand}{i === 0 && <span className="ml-2 text-xs font-semibold text-emerald-700">Lowest</span>}</div><div className="text-xs text-slate-500">{m.manufacturer}</div></td>
                  <td className="px-3 py-2.5"><div>{m.seller}</div><div className="text-xs text-slate-500">{m.seller_type}</div></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{m.pack_units}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{inr(m.price)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{inr(m.unit_price)}</td>
                  <td className="px-3 py-2.5"><Verify v={m.verification} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-slate-500">Source: {r.match.source}</p>
      </Panel>
      {r.not_equivalent.length > 0 && (
        <Panel title="Same ingredient but NOT interchangeable" testId="not-equivalent-panel">
          <ul className="space-y-2 text-sm">
            {r.not_equivalent.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><b>{m.brand}</b> · {m.strength} · {m.form} · {m.release}</span><span className="tabular-nums text-slate-600">{inr(m.unit_price)}/unit</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-amber-800">Different strength, form or release type. Do not substitute without your doctor's advice.</p>
        </Panel>
      )}
    </div>
  );
}

export default function MedicineComparator() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ocr, setOcr] = useState<{ candidates: string[]; note: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const search = async (term: string) => {
    if (term.trim().length < 2) return;
    setQ(term);
    setParams({ q: term });
    setBusy(true);
    setError("");
    try { setResult((await api.get("/medicines/compare", { params: { q: term } })).data); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };
  useEffect(() => { if (params.get("q")) search(params.get("q") as string); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const scan = async (file?: File) => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    try { setOcr((await api.post("/medicines/ocr", fd)).data); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Medicine price comparator" image="/images/pharmacy.jpg" subtitle="Match by ingredient, strength, dosage form and release type, then compare prices in ₹."
        tags={<><Tag kind="demo">DEMO PRICES</Tag><Tag kind="mock">MOCK OCR</Tag></>} />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); search(q); }}>
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input data-testid="medicine-search-input" className="h-11 pl-9" placeholder="Brand or ingredient, e.g. Dolo 650 or Pantoprazole" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <Button className="h-11" data-testid="compare-btn" disabled={busy} onClick={() => search(q)}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Compare</Button>
        <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden" data-testid="prescription-file-input" onChange={(e) => scan(e.target.files?.[0])} />
        <Button className="h-11" variant="outline" data-testid="scan-prescription-btn" onClick={() => fileRef.current?.click()}><Camera className="mr-2 h-4 w-4" /> Scan prescription</Button>
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">Try:</span>
        {QUICK.map((s) => <button key={s} data-testid={`quick-${s.replace(/\s+/g, "-")}`} onClick={() => search(s)} className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs hover:border-emerald-600">{s}</button>)}
      </div>
      {ocr && (
        <div className="mb-6 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm" data-testid="ocr-candidates">
          <p className="mb-2 text-xs text-violet-900">{ocr.note}</p>
          <div className="flex flex-wrap gap-2">{ocr.candidates.map((c) => <Button key={c} size="sm" variant="outline" onClick={() => search(c)}>{c}</Button>)}</div>
        </div>
      )}
      {error && <ErrorBox message={error} />}
      {result ? <ResultView r={result} /> : !busy && <Empty title="Search a medicine to compare prices" hint="Use the name on your prescription or discharge summary." testId="compare-empty" />}
      <div className="mt-6"><SafetyNote>Prices and sellers are synthetic demo data, not live market prices. Always confirm a substitute with your doctor or pharmacist.</SafetyNote></div>
    </div>
  );
}
