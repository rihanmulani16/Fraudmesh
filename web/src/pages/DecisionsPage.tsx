import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Download, Lock, Snowflake, ArrowUpRight } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import type { components } from "../types/api.generated";

type DecisionListResponse = components["schemas"]["DecisionListResponse"];
type RingListResponse = components["schemas"]["RingListResponse"];

export const DecisionsPage: React.FC = () => {
  const [actionFilter, setActionFilter] = useState<string>("all");

  const { data: decData, isLoading } = useQuery<DecisionListResponse>({
    queryKey: ["decisions-all"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/decisions`)).json(),
  });

  const { data: ringsData } = useQuery<RingListResponse>({
    queryKey: ["rings-for-ledger"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/rings`)).json(),
  });

  const ringLookup = useMemo(() => {
    const map = new Map<string, RingListResponse["items"][number]>();
    for (const r of ringsData?.items ?? []) map.set(r.ring_id, r);
    return map;
  }, [ringsData]);

  const items = useMemo(() => {
    const all = decData?.items ?? [];
    if (actionFilter === "all") return all;
    return all.filter((d) => d.action === actionFilter);
  }, [decData, actionFilter]);

  const counts = useMemo(() => {
    const all = decData?.items ?? [];
    return {
      total: all.length,
      freeze: all.filter((d) => d.action === "freeze").length,
      escalate: all.filter((d) => d.action === "escalate").length,
      dismiss: all.filter((d) => d.action === "dismiss").length,
    };
  }, [decData]);

  const exportCsv = () => {
    const header = "decision_id,ring_id,action,analyst_id,agreed_with_model,ts,reason\n";
    const rows = items
      .map(
        (d) =>
          `"${d.decision_id}","${d.ring_id}","${d.action}","${d.analyst_id}",${d.agreed_with_model},"${d.ts}","${d.reason.replace(/"/g, '""')}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fraudmesh_audit_decisions.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[12px] text-ink-soft mb-1">
            <Lock className="h-3.5 w-3.5 text-safe" />
            Immutable Append-Only SQLite/PostgreSQL Audit Log
          </div>
          <h1 className="text-[24px] font-semibold text-ink">Audit &amp; Frozen Accounts Ledger</h1>
          <p className="text-[13px] text-ink-soft">
            Every freeze, escalation, and dismissal logged by analysts is stored permanently here and cannot be edited or deleted.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCsv}
          disabled={items.length === 0}
          className="control-btn inline-flex items-center gap-1.5 border border-rule bg-surface px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-[#E2E7EE] disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          <span>Export Audit CSV</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { key: "all", label: "All Logged Decisions", val: counts.total, color: "text-ink" },
          { key: "freeze", label: "Frozen Ring Actions", val: counts.freeze, color: "text-alert" },
          { key: "escalate", label: "Escalated to Team", val: counts.escalate, color: "text-caution" },
          { key: "dismiss", label: "Dismissed Alerts", val: counts.dismiss, color: "text-safe" },
        ].map((card) => (
          <button
            key={card.key}
            type="button"
            onClick={() => setActionFilter(card.key)}
            className={`data-surface p-4 text-left transition-colors ${
              actionFilter === card.key ? "border-ink ring-1 ring-ink" : "hover:border-ink-soft"
            }`}
          >
            <div className="text-[12px] text-ink-soft">{card.label}</div>
            <div className={`mt-1 text-[24px] font-semibold tabular-nums ${card.color}`}>{card.val}</div>
          </button>
        ))}
      </div>

      {isLoading && <div className="data-surface h-48 animate-pulse" />}

      {!isLoading && items.length === 0 && (
        <div className="data-surface p-8 text-center text-[14px] text-ink-soft">
          No decisions recorded yet. Open any ring in{" "}
          <Link to="/queue" className="text-[#2F6FB0] underline">
            Ring Queue
          </Link>{" "}
          and click Freeze, Escalate, or Dismiss with a rationale to log it here.
        </div>
      )}

      {items.length > 0 && (
        <div className="data-surface overflow-x-auto">
          <table className="w-full text-left text-[13px] border-collapse">
            <thead>
              <tr className="border-b border-rule bg-paper/50 text-[12px] text-ink-soft">
                <th className="px-4 py-2.5">Decision ID</th>
                <th className="px-4 py-2.5">Ring</th>
                <th className="px-4 py-2.5">Action</th>
                <th className="px-4 py-2.5">Analyst</th>
                <th className="px-4 py-2.5">Rationale</th>
                <th className="px-4 py-2.5">Model match</th>
                <th className="px-4 py-2.5 text-right">Logged (UTC)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule/70">
              {items.map((d) => {
                const ringInfo = ringLookup.get(d.ring_id);
                return (
                  <tr key={d.decision_id} className="hover:bg-paper/40">
                    <td className="px-4 py-3 font-mono text-[12px] text-ink-soft">{d.decision_id}</td>
                    <td className="px-4 py-3">
                      <Link
                        to={`/rings/${d.ring_id}`}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-[#2F6FB0] no-underline hover:underline"
                      >
                        {d.ring_id}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                      {ringInfo && (
                        <div className="text-[11px] text-ink-soft">
                          {ringInfo.member_count} accounts · Banks {ringInfo.banks.join(", ")}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 control-btn px-2.5 py-0.5 text-[12px] font-medium capitalize ${
                          d.action === "freeze"
                            ? "bg-alert/15 text-alert"
                            : d.action === "escalate"
                            ? "bg-caution/15 text-caution"
                            : "bg-safe/15 text-safe"
                        }`}
                      >
                        {d.action === "freeze" && <Snowflake className="h-3 w-3" />}
                        {d.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-[12px]">{d.analyst_id}</td>
                    <td className="px-4 py-3 max-w-md text-ink">{d.reason}</td>
                    <td className="px-4 py-3 text-[12px]">
                      {d.agreed_with_model ? (
                        <span className="text-safe font-medium">Agreed</span>
                      ) : (
                        <span className="text-caution font-medium">Overrode ({d.model_recommendation})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[12px] text-ink-soft">{d.ts}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
};
