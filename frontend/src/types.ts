export type Role = "admin" | "doctor" | "receptionist" | "patient";
export type TokenStatus = "waiting" | "near_turn" | "called" | "in_consultation" | "done" | "no_show" | "cancelled";

export interface Doctor {
  id: string;
  name: string;
  department: string;
  code: string;
  room: string;
  avg_consult_min: number;
  waiting?: number;
  est_wait_min?: number;
}

export interface Me {
  user_id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  doctor_id?: string | null;
  doctor?: Doctor | null;
  notification_provider: string;
}

export interface Token {
  id: string;
  token_no: string;
  doctor_id: string;
  date: string;
  patient_name: string;
  phone: string;
  age?: number | null;
  reason: string;
  slot?: string;
  source: "online" | "walkin";
  status: TokenStatus;
  position: number | null;
  ahead: number;
  eta_min: number;
  doctor?: Pick<Doctor, "id" | "name" | "department" | "room" | "avg_consult_min">;
  now_serving?: string | null;
}

export interface Notification {
  id: string;
  token_no: string;
  patient_name: string;
  to: string;
  channel: "sms" | "whatsapp";
  event: string;
  message: string;
  provider: string;
  status: string;
  created_at: string;
}

export interface Notes {
  chief_complaint: string;
  history: string;
  examination: string;
  diagnosis: string;
  plan: string;
  prescriptions: string[];
}

export interface Consultation {
  id: string;
  token_id: string;
  token_no: string;
  patient_name: string;
  age?: number | null;
  reason: string;
  consent: { given: boolean; method?: string; recorded_by?: string; at?: string };
  recording: { duration_sec: number; source: string; stt_provider: string } | null;
  transcript: { en?: string[]; hi?: string[]; mr?: string[] };
  notes: Notes | null;
  notes_status: "none" | "draft" | "approved";
  approved_by?: string;
  approved_at?: string;
}

export interface SummarySection {
  key: string;
  title: string;
  items: { text: string; source: string; source_line: number }[];
}

export interface Discharge {
  id: string;
  patient_name: string;
  patient_email: string;
  file_name: string;
  ocr_method: string;
  ocr_text?: string;
  summary?: { en: SummarySection[]; hi: SummarySection[]; mr: SummarySection[] };
  medicine_queries?: string[];
  uploaded_by_name: string;
  created_at: string;
}

export interface Medicine {
  id: string;
  brand: string;
  manufacturer: string;
  ingredient: string;
  strength: string;
  form: string;
  release: string;
  pack_units: number;
  price: number;
  unit_price: number;
  seller: string;
  seller_type: string;
  verification: "verified_demo" | "listed_demo" | "unverified";
  source: string;
}
