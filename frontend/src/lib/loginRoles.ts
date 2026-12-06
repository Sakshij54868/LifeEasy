import { ClipboardList, ShieldCheck, Stethoscope, UserRound } from "lucide-react";

export type LoginRole = "patient" | "doctor" | "receptionist" | "admin";

export const LOGIN_ROLES: { key: LoginRole; label: string; icon: any; blurb: string; hint: string }[] = [
  { key: "patient", label: "Patient", icon: UserRound, blurb: "Book tokens, track your turn, read discharge reports",
    hint: "New here? Use “Sign up” below to create a free patient account." },
  { key: "doctor", label: "Doctor", icon: Stethoscope, blurb: "Your OPD queue, consultation recorder & notes",
    hint: "Sign in with your own email. First time? Sign up, then ask the hospital admin to set your role to Doctor in Users & roles." },
  { key: "receptionist", label: "Receptionist", icon: ClipboardList, blurb: "Walk-in registration and queue control",
    hint: "Sign in with your own email. First time? Sign up, then ask the hospital admin to set your role to Receptionist." },
  { key: "admin", label: "Admin", icon: ShieldCheck, blurb: "Users & roles, audit logs, demo reset",
    hint: "Sign in with the admin email registered for this hospital." },
];

const KEY = "le_login_as";
export const rememberLoginRole = (r: LoginRole) => sessionStorage.setItem(KEY, r);
export const loginRole = (): LoginRole => (sessionStorage.getItem(KEY) as LoginRole) || "patient";
export const clearLoginRole = () => sessionStorage.removeItem(KEY);
