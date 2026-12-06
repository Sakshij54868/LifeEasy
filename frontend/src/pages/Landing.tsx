import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, BellRing, FileText, HeartPulse, Mic, Pill, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/common";
import { LOGIN_ROLES } from "@/lib/loginRoles";

const FEATURES = [
  { icon: Ticket, title: "Queueless tokens", text: "Online bookings and walk-ins share one fair queue per doctor, with live position and wait time." },
  { icon: BellRing, title: "Near-turn alerts", text: "SMS and WhatsApp alerts when your turn is close, so you don't wait in a crowded corridor." },
  { icon: Mic, title: "Consultation assistant", text: "Consent-first recording, transcript in English, Hindi and Marathi, and AI draft notes the doctor approves." },
  { icon: FileText, title: "Discharge decoder", text: "Upload a discharge slip and read it in plain language, with every line linked back to the source." },
  { icon: Pill, title: "Medicine price check", text: "Compare same-ingredient, same-strength medicines and see where you can save in ₹." },
];

const TokenPreview = () => (
  <div className="token-pass w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6">
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium text-slate-500">Your token · General Medicine</span>
      <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-800">Near turn</span>
    </div>
    <div className="mt-3 text-5xl font-semibold tabular-nums tracking-tight text-slate-900">GEN-107</div>
    <div className="mt-1 text-sm text-slate-600">Dr. Priya Nair · Chamber 4</div>
    <div className="my-5 border-t border-dashed border-slate-300" />
    <div className="grid grid-cols-2 gap-4">
      <div><div className="text-xs text-slate-500">Ahead of you</div><div className="text-2xl font-semibold tabular-nums">2</div></div>
      <div><div className="text-xs text-slate-500">Est. wait</div><div className="text-2xl font-semibold tabular-nums">16 min</div></div>
    </div>
    <div className="mt-5 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">WhatsApp + SMS: "Your turn is near! Please wait near Chamber 4."</div>
  </div>
);

export default function Landing() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="cross-pattern">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-emerald-700 text-white"><HeartPulse className="h-5 w-5" /></div>
          <span className="text-lg font-semibold">Life Easy</span>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="ghost" className="hidden sm:inline-flex" data-testid="landing-display-btn"><a href="/display">Waiting-room display</a></Button>
          <Button asChild variant="outline" data-testid="landing-staff-login-btn"><Link to="/sign-in?as=doctor">Staff login</Link></Button>
          <Button asChild variant="ghost" data-testid="landing-signin-btn"><Link to="/sign-in?as=patient">Sign in</Link></Button>
          <Button asChild className="hidden sm:inline-flex" data-testid="landing-signup-btn"><Link to="/sign-up">Create account</Link></Button>
        </div>
      </header>
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:pt-16">
        <div>
          <div className="mb-5 flex flex-wrap gap-1.5">
            <Tag kind="demo">DEMO HOSPITAL</Tag><Tag kind="mock">MOCK INTEGRATIONS</Tag>
          </div>
          <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            Hospital visits,<br /><span className="text-emerald-700">without the waiting room.</span>
          </h1>
          <p className="mt-6 max-w-xl text-base text-slate-600 md:text-lg">
            Life Easy connects patients, reception and doctors in one workflow: book a token, get alerted before your turn, and leave with notes and discharge advice you can actually understand.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg" data-testid="hero-get-started-btn"><Link to="/sign-up">Get started <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline" data-testid="hero-signin-btn"><Link to="/sign-in?as=patient">I already have an account</Link></Button>
          </div>
          <div className="mt-8" data-testid="login-by-role">
            <div className="mb-2 text-sm font-medium text-slate-700">Sign in to your workspace</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {LOGIN_ROLES.map((r) => (
                <Link key={r.key} to={`/sign-in?as=${r.key}`} data-testid={`landing-login-${r.key}`}
                  className="group rounded-lg border border-slate-200 bg-white p-3 hover:border-emerald-600">
                  <r.icon className="h-5 w-5 text-emerald-700" />
                  <div className="mt-2 text-sm font-semibold text-slate-900">{r.label} login</div>
                  <div className="mt-0.5 text-xs leading-snug text-slate-500">{r.blurb}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
        <div className="relative flex justify-center lg:justify-end">
          <img src="/images/reception.jpg" alt="Hospital reception desk helping a patient" className="h-[340px] w-full max-w-md rounded-2xl object-cover object-bottom sm:h-[520px]" />
          <div className="absolute -bottom-6 left-0 w-[85%] max-w-sm sm:left-6 lg:-left-10"><TokenPreview /></div>
        </div>
      </section>
      </div>
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-px px-4 py-14 sm:grid-cols-2 sm:px-8 lg:grid-cols-5">
          {FEATURES.map((f) => (
            <div key={f.title} className="p-5">
              <f.icon className="h-5 w-5 text-emerald-700" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { img: "/images/doctor.jpg", title: "For doctors", text: "Record with consent, review tri-lingual transcripts and approve AI draft notes." },
            { img: "/images/chart.jpg", title: "For patients", text: "Discharge papers explained in English, Hindi and Marathi, line by line." },
            { img: "/images/pharmacy.jpg", title: "At the pharmacy", text: "Same salt, same strength, lower price: compare before you buy." },
          ].map((c) => (
            <figure key={c.title} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <img src={c.img} alt={c.title} className="h-52 w-full object-cover" />
              <figcaption className="p-5"><div className="font-semibold text-slate-900">{c.title}</div><p className="mt-1 text-sm text-slate-600">{c.text}</p></figcaption>
            </figure>
          ))}
        </div>
      </section>
      <footer className="mx-auto max-w-7xl px-4 py-8 text-xs text-slate-500 sm:px-8">
        Prototype for demonstration only. Uses synthetic patient data. AI outputs are drafts that require a registered medical practitioner's approval.
      </footer>
    </div>
  );
}
