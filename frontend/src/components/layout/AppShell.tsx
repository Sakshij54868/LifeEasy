import React from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { ArrowLeft, Bell, ClipboardList, ExternalLink, FileText, HeartPulse, LayoutList, Monitor, Pill, ShieldCheck, Ticket, Users } from "lucide-react";
import { useMe } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Tag } from "@/components/common";
import type { Role } from "@/types";

type NavItem = { to: string; label: string; icon: any; roles: Role[] };

const NAV: NavItem[] = [
  { to: "/patient", label: "My token", icon: Ticket, roles: ["patient"] },
  { to: "/queue", label: "Queue board", icon: LayoutList, roles: ["admin", "receptionist", "doctor"] },
  { to: "/discharges", label: "Discharge", icon: FileText, roles: ["admin", "receptionist", "doctor", "patient"] },
  { to: "/medicines", label: "Medicine prices", icon: Pill, roles: ["admin", "receptionist", "doctor", "patient"] },
  { to: "/notifications", label: "Alerts log", icon: Bell, roles: ["admin", "receptionist", "doctor"] },
  { to: "/admin/users", label: "Users & roles", icon: Users, roles: ["admin"] },
  { to: "/admin/audit", label: "Audit logs", icon: ClipboardList, roles: ["admin"] },
];

const linkCls = ({ isActive }: { isActive: boolean }) =>
  cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium",
    isActive ? "bg-emerald-50 text-emerald-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900");

const Brand = () => (
  <div className="flex items-center gap-2.5">
    <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-700 text-white">
      <HeartPulse className="h-5 w-5" />
    </div>
    <div className="leading-tight">
      <div className="text-base font-semibold text-slate-900">Life Easy</div>
      <div className="text-[11px] text-slate-500">Apex Demo Hospital · Mumbai</div>
    </div>
  </div>
);

function BackBar({ home }: { home: string }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (pathname === home || pathname === "/") return null;
  const parent = pathname.startsWith("/consultation/") ? "/queue"
    : /^\/discharges\/.+/.test(pathname) ? "/discharges" : home;
  const goBack = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(parent));
  return (
    <div className="mb-4 flex items-center gap-3">
      <button data-testid="back-btn" onClick={goBack} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>
      <NavLink to={home} data-testid="back-home-link" className="text-sm text-slate-500 hover:text-slate-900">Home</NavLink>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const items = me ? NAV.filter((n) => n.roles.includes(me.role)) : [];
  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="cross-pattern border-b border-slate-200 bg-emerald-50/40 px-5 py-4"><Brand /></div>
        <nav data-testid="sidebar-nav" className="flex-1 space-y-1 px-3 py-4">
          {items.map((n) => (
            <NavLink key={n.to} to={n.to} className={linkCls} data-testid={`nav-${n.to.replace(/\//g, "-").slice(1)}`}>
              <n.icon className="h-4 w-4" /> {n.label}
            </NavLink>
          ))}
          {me && me.role !== "patient" && (
            <a href="/display" target="_blank" rel="noreferrer" data-testid="nav-display" className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
              <Monitor className="h-4 w-4" /> Waiting-room TV <ExternalLink className="ml-auto h-3.5 w-3.5" />
            </a>
          )}
        </nav>
        <div className="border-t border-slate-200 p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            <Tag kind="demo">DEMO DATA</Tag>
            <Tag kind="mock">MOCK SMS/WHATSAPP</Tag>
            <Tag kind="ai">AI NEEDS REVIEW</Tag>
          </div>
          <div className="flex items-center gap-3">
            <UserButton />
            <div className="min-w-0 leading-tight">
              <div data-testid="current-user-name" className="truncate text-sm font-medium text-slate-900">{me?.name}</div>
              <div data-testid="current-user-role" className="text-xs text-emerald-700">{me ? ROLE_LABEL[me.role] : ""}{me?.doctor ? ` · ${me.doctor.department}` : ""}</div>
            </div>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
          <span data-testid="mobile-user-role" className="text-xs font-medium text-emerald-700">{me ? ROLE_LABEL[me.role] : ""}</span>
          <UserButton />
        </div>
      </header>

      <main className="pb-24 lg:pb-10 lg:pl-64">
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 sm:px-8" data-testid="demo-banner">
          <ShieldCheck className="mr-1.5 inline h-3.5 w-3.5" />
          Hackathon prototype · synthetic patients only · SMS/WhatsApp alerts run in <b>MOCK mode</b> · AI transcripts, translations and summaries can be wrong and need doctor review. Not for real clinical use.
        </div>
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">{me && <BackBar home={me.role === "patient" ? "/patient" : "/queue"} />}{children}</div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-slate-200 bg-white px-1 py-1.5 lg:hidden" data-testid="mobile-nav">
        {items.slice(0, 5).map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => cn("flex min-w-[56px] flex-col items-center gap-0.5 rounded-md px-2 py-1.5 text-[11px] font-medium", isActive ? "text-emerald-700" : "text-slate-500")}>
            <n.icon className="h-5 w-5" /> {n.label.split(" ")[0]}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
