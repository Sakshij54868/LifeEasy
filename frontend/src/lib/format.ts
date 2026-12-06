import type { TokenStatus } from "@/types";

export const STATUS_META: Record<TokenStatus, { label: string; cls: string }> = {
  waiting: { label: "Waiting", cls: "bg-amber-50 text-amber-800 border-amber-200" },
  near_turn: { label: "Near turn", cls: "bg-blue-50 text-blue-800 border-blue-200" },
  called: { label: "Called", cls: "bg-emerald-600 text-white border-emerald-600" },
  in_consultation: { label: "In consultation", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" },
  done: { label: "Done", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  no_show: { label: "No-show", cls: "bg-red-50 text-red-800 border-red-200" },
  cancelled: { label: "Cancelled", cls: "bg-red-50 text-red-800 border-red-200" },
};

export const ROLE_LABEL: Record<string, string> = {
  admin: "Admin", doctor: "Doctor", receptionist: "Receptionist", patient: "Patient",
};

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

export const time = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });

export const nextDays = (n: number) => {
  const out: { value: string; label: string }[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(Date.now() + i * 86400000);
    const value = d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" });
    out.push({ value, label });
  }
  return out;
};

export const downloadText = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};
