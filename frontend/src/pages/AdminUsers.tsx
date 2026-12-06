import React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, ErrorBox, Loading, PageHeader, SafetyNote } from "@/components/common";
import { errMsg, useApi, useGet, useMe } from "@/lib/api";
import { ROLE_LABEL } from "@/lib/format";

type UsersData = { roles: string[]; doctors: { id: string; name: string; department: string }[]; users: any[] };

export default function AdminUsers() {
  const api = useApi();
  const qc = useQueryClient();
  const { data: me } = useMe();
  const { data, isLoading, error } = useGet<UsersData>(["users"], "/users");

  const update = async (u: any, role: string, doctor_id?: string) => {
    if (role === "doctor" && !doctor_id) {
      qc.setQueryData<UsersData>(["users"], (old) => old && { ...old, users: old.users.map((x) => (x.user_id === u.user_id ? { ...x, _pendingDoctor: true } : x)) });
      return toast.message("Now pick the doctor profile for this account");
    }
    try {
      await api.patch(`/users/${u.user_id}/role`, { role, doctor_id: doctor_id ?? null });
      toast.success("Role updated");
      qc.invalidateQueries({ queryKey: ["users"] });
      if (u.user_id === me?.user_id) qc.invalidateQueries({ queryKey: ["me"] });
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Users & roles" subtitle="Everyone who signs up starts as a Patient. Promote staff here; doctors must be linked to their doctor profile." />
      <div className="mb-4"><SafetyNote>Roles are enforced on the server for every request. Changing a role takes effect on the user's next action.</SafetyNote></div>
      {isLoading && <Loading />}
      {error && <ErrorBox message={errMsg(error)} />}
      {data && !data.users.length && <Empty title="No users yet" />}
      {data && data.users.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-sm" data-testid="users-table">
            <thead className="bg-slate-100 text-left text-xs font-medium text-slate-600">
              <tr><th className="px-3 py-2.5">Name</th><th className="px-3 py-2.5">Email</th><th className="px-3 py-2.5">Role</th><th className="px-3 py-2.5">Doctor profile</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u) => (
                <tr key={u.user_id} data-testid={`user-row-${u.email}`}>
                  <td className="px-3 py-2.5 font-medium">{u.name}</td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">{u.email}</td>
                  <td className="px-3 py-2.5">
                    <Select value={u._pendingDoctor ? "doctor" : u.role} onValueChange={(v) => update(u, v, v === "doctor" ? u.doctor_id : undefined)}>
                      <SelectTrigger className="w-40" data-testid={`role-select-${u.email}`}><SelectValue /></SelectTrigger>
                      <SelectContent>{data.roles.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r] || r}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="px-3 py-2.5">
                    {(u.role === "doctor" || u._pendingDoctor) ? (
                      <Select value={u.doctor_id ?? ""} onValueChange={(v) => update(u, "doctor", v)}>
                        <SelectTrigger className="w-56" data-testid={`doctor-link-select-${u.email}`}><SelectValue placeholder="Link doctor profile" /></SelectTrigger>
                        <SelectContent>{data.doctors.map((d) => <SelectItem key={d.id} value={d.id}>{d.name} · {d.department}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : <span className="text-xs text-slate-400">–</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
