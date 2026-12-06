import React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Empty, PageHeader, Tag } from "@/components/common";
import { errMsg, useApi, useGet } from "@/lib/api";
import { downloadText, ROLE_LABEL, time } from "@/lib/format";
import { NotificationTable } from "@/pages/NotificationsPage";
import type { Notification } from "@/types";

const Table = ({ rows, cols, testId }: { rows: any[]; cols: { h: string; r: (x: any) => React.ReactNode }[]; testId: string }) => {
  if (!rows.length) return <Empty title="Nothing logged yet" testId={`${testId}-empty`} />;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[760px] text-sm" data-testid={testId}>
        <thead className="bg-slate-100 text-left text-xs font-medium text-slate-600"><tr>{cols.map((c) => <th key={c.h} className="px-3 py-2.5">{c.h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((x) => <tr key={x.id}>{cols.map((c) => <td key={c.h} className="px-3 py-2.5 align-top">{c.r(x)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
};

const actor = (x: any) => <span>{x.actor_name || "System"} <span className="text-xs text-slate-500">({ROLE_LABEL[x.actor_role] || x.actor_role})</span></span>;
const when = (x: any) => <span className="whitespace-nowrap text-xs tabular-nums text-slate-600">{time(x.created_at)}</span>;

export default function AuditPage() {
  const api = useApi();
  const qc = useQueryClient();
  const { data: audit = [] } = useGet<any[]>(["audit"], "/audit", { refetchInterval: 10000 });
  const { data: overrides = [] } = useGet<any[]>(["overrides"], "/overrides", { refetchInterval: 10000 });
  const { data: notes = [] } = useGet<Notification[]>(["notifications"], "/notifications", { refetchInterval: 10000 });

  const exportCsv = () => {
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = ["time,actor,role,action,target,details", ...audit.map((a) => [a.created_at, a.actor_name, a.actor_role, a.action, a.target, JSON.stringify(a.details)].map(esc).join(","))].join("\n");
    downloadText("life_easy_audit_log.csv", csv);
  };
  const reset = async () => {
    if (!window.confirm("Reset today's demo queues? Active tokens are archived and the seeded demo queue is restored.")) return;
    try {
      await api.post("/admin/reset-demo");
      toast.success("Demo queues reset");
      qc.invalidateQueries();
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageHeader title="Audit & governance" subtitle="Who changed what: token status changes, queue overrides, consent, AI note approvals and alerts."
        tags={<Tag kind="demo">DEMO DATA</Tag>}
        action={<><Button variant="outline" data-testid="reset-demo-btn" onClick={reset}><RotateCcw className="mr-2 h-4 w-4" /> Reset demo queues</Button>
          <Button data-testid="export-audit-btn" onClick={exportCsv}><Download className="mr-2 h-4 w-4" /> Export audit log</Button></>} />
      <Tabs defaultValue="audit">
        <TabsList>
          <TabsTrigger value="audit" data-testid="tab-audit">Audit trail ({audit.length})</TabsTrigger>
          <TabsTrigger value="overrides" data-testid="tab-overrides">Queue overrides ({overrides.length})</TabsTrigger>
          <TabsTrigger value="alerts" data-testid="tab-alerts">Alerts ({notes.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="audit">
          <Table testId="audit-table" rows={audit} cols={[
            { h: "Time", r: when }, { h: "Actor", r: actor }, { h: "Action", r: (x) => <code className="text-xs">{x.action}</code> },
            { h: "Target", r: (x) => <b className="tabular-nums">{x.target}</b> },
            { h: "Details", r: (x) => <span className="text-xs text-slate-600">{Object.entries(x.details || {}).map(([k, v]) => `${k}: ${v}`).join(" · ")}</span> },
          ]} />
        </TabsContent>
        <TabsContent value="overrides">
          <Table testId="overrides-table" rows={overrides} cols={[
            { h: "Time", r: when }, { h: "Token", r: (x) => <b className="tabular-nums">{x.token_no}</b> }, { h: "Override", r: (x) => x.action.replace("_", " ") },
            { h: "Reason", r: (x) => x.reason }, { h: "By", r: actor },
            { h: "Details", r: (x) => <span className="text-xs text-slate-600">{Object.entries(x.details || {}).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${v}`).join(" · ")}</span> },
          ]} />
        </TabsContent>
        <TabsContent value="alerts"><NotificationTable rows={notes} /></TabsContent>
      </Tabs>
    </div>
  );
}
