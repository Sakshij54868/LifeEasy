import React from "react";
import { Inbox, Loader2, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUS_META } from "@/lib/format";
import type { TokenStatus } from "@/types";

export const StatusBadge = ({ status, testId }: { status: TokenStatus; testId?: string }) => (
  <span data-testid={testId} className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", STATUS_META[status].cls)}>
    {STATUS_META[status].label}
  </span>
);

const TAG_CLS = {
  demo: "bg-slate-100 text-slate-700 border-slate-300",
  mock: "bg-violet-50 text-violet-800 border-violet-200",
  ai: "bg-amber-50 text-amber-800 border-amber-300",
  ok: "bg-emerald-50 text-emerald-800 border-emerald-200",
  info: "bg-blue-50 text-blue-800 border-blue-200",
};

export const Tag = ({ kind, children, testId }: { kind: keyof typeof TAG_CLS; children: React.ReactNode; testId?: string }) => (
  <span data-testid={testId} className={cn("inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide", TAG_CLS[kind])}>
    {children}
  </span>
);

export const PageHeader = ({ title, subtitle, tags, action, image }: { title: string; subtitle?: string; tags?: React.ReactNode; action?: React.ReactNode; image?: string }) => {
  if (image) {
    return (
      <div className="relative mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white" data-testid="page-hero">
        <img src={image} alt="" className="absolute inset-y-0 right-0 hidden h-full w-[42%] object-cover md:block" />
        <div className="absolute inset-y-0 right-0 hidden w-[42%] bg-gradient-to-r from-white via-white/40 to-transparent md:block" />
        <div className="cross-pattern relative flex flex-col gap-4 p-5 sm:p-7 md:max-w-[62%]">
          <div className="flex flex-wrap gap-1.5">{tags}</div>
          <div>
            <h1 data-testid="page-title" className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-1 max-w-xl text-sm text-slate-600">{subtitle}</p>}
          </div>
          {action && <div className="flex flex-wrap gap-2">{action}</div>}
        </div>
      </div>
    );
  }
  return (
  <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">{tags}</div>
      <h1 data-testid="page-title" className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{title}</h1>
      {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-600">{subtitle}</p>}
    </div>
    {action && <div className="flex flex-wrap gap-2">{action}</div>}
  </div>
  );
};

export const Panel = ({ title, right, children, className, testId }: { title?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string; testId?: string }) => (
  <section data-testid={testId} className={cn("rounded-lg border border-slate-200 bg-white", className)}>
    {title && (
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {right}
      </header>
    )}
    <div className="p-4">{children}</div>
  </section>
);

export const Empty = ({ title, hint, testId }: { title: string; hint?: string; testId?: string }) => (
  <div data-testid={testId} className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 px-6 py-10 text-center">
    <Inbox className="h-6 w-6 text-slate-400" />
    <p className="text-sm font-medium text-slate-800">{title}</p>
    {hint && <p className="max-w-sm text-xs text-slate-500">{hint}</p>}
  </div>
);

export const Loading = () => (
  <div data-testid="loading" className="flex items-center gap-2 py-10 text-sm text-slate-500">
    <Loader2 className="h-4 w-4 animate-spin" /> Loading…
  </div>
);

export const ErrorBox = ({ message }: { message: string }) => (
  <div data-testid="error-box" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{message}</div>
);

export const SafetyNote = ({ children, testId }: { children: React.ReactNode; testId?: string }) => (
  <div data-testid={testId} className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-relaxed text-amber-900">
    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
    <div>{children}</div>
  </div>
);

export const Stat = ({ label, value, testId }: { label: string; value: React.ReactNode; testId?: string }) => (
  <div className="px-4 py-3">
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div data-testid={testId} className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value}</div>
  </div>
);
