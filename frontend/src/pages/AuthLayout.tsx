import React from "react";
import { HeartPulse } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <div className="hidden w-[44%] flex-col justify-between bg-emerald-800 p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-white text-emerald-800"><HeartPulse className="h-5 w-5" /></div>
          <span className="text-lg font-semibold">Life Easy</span>
        </div>
        <div>
          <h2 className="text-4xl font-semibold leading-tight">One queue. Clear notes.<br />Simple discharge advice.</h2>
          <p className="mt-4 max-w-md text-emerald-100">Patients, receptionists and doctors each get their own workspace. Your role is decided by the hospital, not by you.</p>
        </div>
        <p className="text-xs text-emerald-200">Apex Demo Hospital · synthetic demo data only</p>
      </div>
      <div className="flex flex-1 items-center justify-center px-4 py-10">{children}</div>
    </div>
  );
}
