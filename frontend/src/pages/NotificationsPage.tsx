import React from "react";
import { Empty, ErrorBox, Loading, PageHeader, Tag } from "@/components/common";
import { errMsg, useGet } from "@/lib/api";
import { time } from "@/lib/format";
import type { Notification } from "@/types";

const EVENT_LABEL: Record<string, string> = { token_created: "Token created", near_turn: "Near turn", called: "Called", cancelled: "Cancelled" };

export function NotificationTable({ rows }: { rows: Notification[] }) {
  if (!rows.length) return <Empty title="No alerts yet" testId="notifications-empty" />;
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full min-w-[820px] text-sm" data-testid="notifications-table">
        <thead className="bg-slate-100 text-left text-xs font-medium text-slate-600">
          <tr><th className="px-3 py-2.5">Time</th><th className="px-3 py-2.5">Token</th><th className="px-3 py-2.5">Event</th><th className="px-3 py-2.5">Channel</th><th className="px-3 py-2.5">To</th><th className="px-3 py-2.5">Message</th><th className="px-3 py-2.5">Delivery</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((n) => (
            <tr key={n.id}>
              <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums text-slate-600">{time(n.created_at)}</td>
              <td className="px-3 py-2.5 font-semibold tabular-nums">{n.token_no}<div className="text-xs font-normal text-slate-500">{n.patient_name}</div></td>
              <td className="px-3 py-2.5">{EVENT_LABEL[n.event] || n.event}</td>
              <td className="px-3 py-2.5"><Tag kind={n.channel === "whatsapp" ? "ok" : "info"}>{n.channel === "whatsapp" ? "WhatsApp" : "SMS"}</Tag></td>
              <td className="whitespace-nowrap px-3 py-2.5 text-xs tabular-nums">{n.to}</td>
              <td className="max-w-md px-3 py-2.5 text-xs text-slate-700">{n.message}</td>
              <td className="px-3 py-2.5"><Tag kind="mock">{n.status} · {n.provider}</Tag></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function NotificationsPage() {
  const { data, isLoading, error } = useGet<Notification[]>(["notifications"], "/notifications", { refetchInterval: 8000 });
  return (
    <div>
      <PageHeader title="Patient alerts log" subtitle="Every SMS and WhatsApp alert triggered by the queue: token created, near turn, called and cancelled."
        tags={<Tag kind="mock">MOCK PROVIDER · NO REAL MESSAGES SENT</Tag>} />
      {isLoading && <Loading />}
      {error && <ErrorBox message={errMsg(error)} />}
      {data && <NotificationTable rows={data} />}
    </div>
  );
}
