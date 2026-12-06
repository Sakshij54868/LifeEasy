import React, { useEffect } from "react";
import { toast } from "sonner";
import { clearLoginRole, loginRole } from "@/lib/loginRoles";
import { ROLE_LABEL } from "@/lib/format";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Show, SignIn, SignUp } from "@clerk/react";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import { Toaster } from "@/components/ui/sonner";
import AppShell from "@/components/layout/AppShell";
import { useMe } from "@/lib/api";
import { ErrorBox, Loading } from "@/components/common";
import type { Role } from "@/types";
import Landing from "@/pages/Landing";
import AuthLayout from "@/pages/AuthLayout";
import PatientHome from "@/pages/PatientHome";
import QueueBoard from "@/pages/QueueBoard";
import ConsultationPage from "@/pages/ConsultationPage";
import DischargeList from "@/pages/DischargeList";
import DischargeUpload from "@/pages/DischargeUpload";
import DischargeDetail from "@/pages/DischargeDetail";
import MedicineComparator from "@/pages/MedicineComparator";
import NotificationsPage from "@/pages/NotificationsPage";
import AdminUsers from "@/pages/AdminUsers";
import AuditPage from "@/pages/AuditPage";
import WaitingDisplay from "@/pages/WaitingDisplay";

const STAFF: Role[] = ["admin", "doctor", "receptionist"];

function RoleHome() {
  const { data: me, isLoading, error } = useMe();
  useEffect(() => {
    if (!me) return;
    const wanted = loginRole();
    if (wanted !== "patient" && wanted !== me.role) {
      toast.warning(`Your account is not set up as ${ROLE_LABEL[wanted]} yet`, {
        description: "Ask the hospital admin to assign your role in Users & roles. You are signed in as " + ROLE_LABEL[me.role] + ".",
        duration: 10000,
      });
    }
    clearLoginRole();
  }, [me]);
  if (isLoading) return <Loading />;
  if (error || !me) return <ErrorBox message="Could not load your account. Please refresh." />;
  return <Navigate to={me.role === "patient" ? "/patient" : "/queue"} replace />;
}

function Guard({ roles, children }: { roles?: Role[]; children: React.ReactNode }) {
  const { data: me, isLoading } = useMe();
  if (isLoading || !me) return <Loading />;
  if (roles && !roles.includes(me.role)) {
    return <ErrorBox message="Your role does not have access to this page." />;
  }
  return <>{children}</>;
}

function Protected({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Show when="signed-in"><AppShell>{children}</AppShell></Show>
      <Show when="signed-out"><Navigate to="/sign-in" replace /></Show>
    </>
  );
}

const page = (el: React.ReactNode, roles?: Role[]) => <Protected><Guard roles={roles}>{el}</Guard></Protected>;

export default function App() {
  return (
    <BrowserRouter>
      <ClerkAuthProvider>
        <Routes>
          <Route path="/" element={<><Show when="signed-out"><Landing /></Show><Show when="signed-in"><AppShell><RoleHome /></AppShell></Show></>} />
          <Route path="/sign-in/*" element={<AuthLayout><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthLayout>} />
          <Route path="/sign-up/*" element={<AuthLayout><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthLayout>} />
          <Route path="/patient" element={page(<PatientHome />, ["patient"])} />
          <Route path="/queue" element={page(<QueueBoard />, STAFF)} />
          <Route path="/consultation/:tokenId" element={page(<ConsultationPage />, ["doctor", "admin"])} />
          <Route path="/discharges" element={page(<DischargeList />)} />
          <Route path="/discharges/new" element={page(<DischargeUpload />, STAFF)} />
          <Route path="/discharges/:id" element={page(<DischargeDetail />)} />
          <Route path="/medicines" element={page(<MedicineComparator />)} />
          <Route path="/notifications" element={page(<NotificationsPage />, STAFF)} />
          <Route path="/admin/users" element={page(<AdminUsers />, ["admin"])} />
          <Route path="/admin/audit" element={page(<AuditPage />, ["admin"])} />
          <Route path="/display" element={<WaitingDisplay />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Toaster position="top-right" richColors />
      </ClerkAuthProvider>
    </BrowserRouter>
  );
}
