import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, HeartPulse } from "lucide-react";
import { cn } from "@/lib/utils";
import { LOGIN_ROLES, LoginRole, loginRole, rememberLoginRole } from "@/lib/loginRoles";

function RolePicker() {
  const [params] = useSearchParams();
  const [role, setRole] = useState<LoginRole>(loginRole());
  useEffect(() => {
    const as = params.get("as") as LoginRole | null;
    if (as && LOGIN_ROLES.some((r) => r.key === as)) {
      setRole(as);
      rememberLoginRole(as);
    }
  }, [params]);
  const pick = (r: LoginRole) => { setRole(r); rememberLoginRole(r); };
  const current = LOGIN_ROLES.find((r) => r.key === role)!;
  return (
    <div className="w-full max-w-[400px]" data-testid="login-role-picker">
      <div className="mb-2 text-sm font-medium text-slate-700">I am signing in as</div>
      <div className="grid grid-cols-4 gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
        {LOGIN_ROLES.map((r) => (
          <button key={r.key} type="button" data-testid={`login-role-${r.key}`} onClick={() => pick(r.key)}
            className={cn("flex flex-col items-center gap-1 rounded-md px-1 py-2 text-xs font-medium", role === r.key ? "bg-emerald-700 text-white" : "text-slate-600 hover:bg-slate-100")}>
            <r.icon className="h-4 w-4" /> {r.label}
          </button>
        ))}
      </div>
      <p className="mt-2 rounded-md bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-900" data-testid="login-role-hint">
        <b>{current.label} login.</b> {current.hint}
      </p>
    </div>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="relative hidden w-[44%] overflow-hidden lg:block">
        <img src="/images/ward.jpg" alt="Clean hospital ward" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-emerald-900/80" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-emerald-800"><HeartPulse className="h-5 w-5" /></div>
            <span className="text-lg font-semibold">Life Easy</span>
          </div>
          <div>
            <h2 className="text-4xl font-semibold leading-tight">One login page<br />for patients and staff.</h2>
            <p className="mt-4 max-w-md text-emerald-50">After signing in you land in your own workspace: Patient, Doctor, Receptionist or Admin. Staff roles are assigned by the hospital admin.</p>
          </div>
          <p className="text-xs text-emerald-100">Apex Demo Hospital · synthetic demo data only</p>
        </div>
      </div>
      <div className="cross-pattern flex flex-1 flex-col items-center px-4 py-6">
        <div className="mb-6 w-full max-w-[400px]">
          <Link to="/" data-testid="auth-back-home" className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100">
            <ArrowLeft className="h-4 w-4" /> Back to home
          </Link>
        </div>
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-5">
          <RolePicker />
          {children}
        </div>
      </div>
    </div>
  );
}
