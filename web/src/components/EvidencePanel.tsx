import React, { useState } from "react";
import type { components } from "../types/api.generated";
import { formatDuration, formatINR, formatTimeUTC } from "../lib/format";
import { AnimatedExplainTree } from "./AnimatedExplainTree";
import { BankChip } from "./BankChip";
import { useConsoleStore } from "../store/useConsoleStore";

type Ring = components["schemas"]["Ring"];
type ClosedCase = components["schemas"]["ClosedCase"];

export const EvidencePanel: React.FC<{ ring: Ring; cases: ClosedCase[] }> = ({ ring, cases }) => {
  const [tab, setTab] = useState<"why" | "tree" | "accounts" | "transactions" | "similar">("why");
  const [showRawAttr, setShowRawAttr] = useState(false);
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [compareCaseId, setCompareCaseId] = useState<string | null>(null);
  const { highlightReason, highlightedReasonId, selectNode, selectEdge, selectedEdgeId } = useConsoleStore();

  const tabBtn = (id: typeof tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(id)}
      className={`px-3 py-2 text-[13px] font-medium border-b-2 transition-colors ${
        tab === id ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </button>
  );

  const comparedCase = cases.find((c) => c.case_id === compareCaseId);

  return (
    <div className="data-surface flex h-[410px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-rule px-4 bg-surface">
        <div className="flex flex-wrap gap-1" role="tablist">
          {tabBtn("why", "Why this alert")}
          {tabBtn("tree", "Decision tree")}
          {tabBtn("accounts", `Accounts (${ring.members.length})`)}
          {tabBtn("transactions", `Transactions (${ring.transactions.length})`)}
          {tabBtn("similar", `Similar (${ring.similar_cases.length})`)}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 text-[13px]">
        {tab === "tree" && <AnimatedExplainTree mode="ring" ring={ring} />}
        {tab === "why" && (
          <div className="space-y-4">
            <ul className="space-y-2.5">
              {ring.reasons.slice(0, 5).map((r) => {
                const isActive = highlightedReasonId === r.reason_id;
                return (
                  <li
                    key={r.reason_id}
                    className={`rounded-[2px] border p-3 transition-colors ${
                      isActive ? "border-alert bg-alert/5" : "border-rule bg-paper/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium text-ink">{r.text}</p>
                      <button
                        type="button"
                        onClick={() =>
                          highlightReason(isActive ? null : r.reason_id, r.node_ids, r.edge_ids)
                        }
                        className="shrink-0 text-[12px] font-medium text-[#2F6FB0] hover:underline"
                      >
                        {isActive ? "Clear highlight" : "Show on graph"}
                      </button>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {Object.entries(r.evidence).map(([k, v]) => (
                        <span
                          key={k}
                          className="rounded-[2px] border border-rule bg-surface px-1.5 py-0.5 text-[11px] tabular-nums text-ink-soft"
                        >
                          {k}: {String(v)}
                        </span>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-rule pt-3">
              <div className="text-[12px] font-medium text-ink-soft mb-1">
                Written from the model&apos;s attributions. Not an independent finding.
              </div>
              <p className="narrative-copy text-[15px] text-ink">{ring.narrative.text}</p>
              <button
                type="button"
                onClick={() => setShowRawAttr((s) => !s)}
                className="mt-2 text-[12px] text-[#2F6FB0] hover:underline"
              >
                {showRawAttr ? "Hide raw risk components" : "See raw risk components"}
              </button>
              {showRawAttr && (
                <pre className="mt-2 rounded-[2px] border border-rule bg-paper p-2 text-[11px] font-mono overflow-x-auto">
                  {JSON.stringify(ring.risk_components, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )}

        {tab === "accounts" && (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule text-[12px] text-ink-soft">
                <th className="py-1.5 pr-2">Account</th>
                <th className="py-1.5 pr-2">Bank</th>
                <th className="py-1.5 pr-2">Role</th>
                <th className="py-1.5 pr-2 text-right">Risk</th>
                <th className="py-1.5 pr-2 text-right">In / Out</th>
                <th className="py-1.5 text-right">Dwell</th>
              </tr>
            </thead>
            <tbody>
              {ring.members.map((m) => (
                <tr
                  key={m.account_token}
                  onClick={() => selectNode(m.account_token, true)}
                  className="cursor-pointer border-b border-rule/60 hover:bg-paper"
                >
                  <td className="py-2 pr-2 font-mono text-[12px] text-[#2F6FB0]">
                    {m.account_token}
                    {ring.latest_decision?.action === "freeze" && (
                      <span className="ml-1.5 rounded-[2px] bg-alert px-1.5 py-0.5 text-[10px] font-semibold text-surface">
                        FROZEN
                      </span>
                    )}
                    {m.federation_flags.length > 0 && (
                      <span className="ml-1.5 rounded-[2px] bg-alert/10 px-1 text-[10px] text-alert">
                        cross-bank device
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-2">
                    <BankChip bank={m.bank} showName={false} />
                  </td>
                  <td className="py-2 pr-2 capitalize">{m.role.replace("_", "-")}</td>
                  <td className="py-2 pr-2 text-right tabular-nums font-medium">{Math.round(m.risk * 100)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {formatINR(m.in_paise)} / {formatINR(m.out_paise)}
                  </td>
                  <td className="py-2 text-right tabular-nums">{formatDuration(m.median_dwell_sec)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "transactions" && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="inline-flex items-center gap-1.5 text-[12px] text-ink-soft">
                <input type="checkbox" checked={flaggedOnly} onChange={(e) => setFlaggedOnly(e.target.checked)} />
                Flagged transfers only
              </label>
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule text-[12px] text-ink-soft">
                  <th className="py-1.5 pr-2">Time</th>
                  <th className="py-1.5 pr-2">From → To</th>
                  <th className="py-1.5 pr-2 text-right">Amount</th>
                  <th className="py-1.5">Signal</th>
                </tr>
              </thead>
              <tbody>
                {ring.transactions
                  .filter((t) => !flaggedOnly || t.flagged)
                  .map((t) => (
                    <tr
                      key={t.txn_id}
                      onClick={() => selectEdge(t.edge_id)}
                      className={`cursor-pointer border-b border-rule/60 hover:bg-paper ${
                        selectedEdgeId === t.edge_id ? "bg-alert/10" : ""
                      }`}
                    >
                      <td className="py-1.5 pr-2 tabular-nums text-[12px]">{formatTimeUTC(t.ts)}</td>
                      <td className="py-1.5 pr-2 font-mono text-[11px]">
                        {t.from.slice(0, 10)} → {t.to.slice(0, 10)}
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums font-medium">{formatINR(t.amount_paise)}</td>
                      <td className="py-1.5 text-[11px] text-alert">{t.flag_reasons[0] ?? t.type}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "similar" && (
          <div className="space-y-3">
            {ring.similar_cases.length === 0 && (
              <p className="text-ink-soft">No historical matches indexed for this synthetic ring yet.</p>
            )}
            {ring.similar_cases.map((sc) => (
              <div key={sc.case_id} className="rounded-[2px] border border-rule bg-paper/40 p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{sc.case_id}</span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-medium control-btn ${
                        sc.outcome === "false_positive"
                          ? "bg-safe/15 text-safe"
                          : "bg-alert/15 text-alert"
                      }`}
                    >
                      {sc.outcome.replace("_", " ")}
                    </span>
                  </div>
                  <span className="tabular-nums text-[12px] font-semibold">
                    {Math.round(sc.similarity * 100)}% match
                  </span>
                </div>
                <p className="mt-1.5 text-[13px] text-ink">{sc.analyst_note}</p>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex flex-wrap gap-1">
                    {sc.matched.map((tag) => (
                      <span key={tag} className="border border-rule bg-surface px-1.5 py-0.5 text-[11px] text-ink-soft">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompareCaseId(compareCaseId === sc.case_id ? null : sc.case_id)}
                    className="text-[12px] font-medium text-[#2F6FB0] hover:underline"
                  >
                    {compareCaseId === sc.case_id ? "Hide shape" : "Compare shapes"}
                  </button>
                </div>
              </div>
            ))}

            {comparedCase && (
              <div className="rounded-[2px] border border-rule bg-surface p-3">
                <div className="text-[12px] font-semibold text-ink mb-1">
                  Shape comparison: {comparedCase.case_id} ({comparedCase.shape_signature})
                </div>
                <svg viewBox="0 0 360 80" className="w-full h-20 bg-paper/50">
                  {comparedCase.ring_snapshot.edges.map((e, i) => {
                    const uIdx = comparedCase.ring_snapshot.nodes.findIndex((n) => n.id === e.from);
                    const vIdx = comparedCase.ring_snapshot.nodes.findIndex((n) => n.id === e.to);
                    const x1 = 40 + Math.max(0, uIdx) * 70;
                    const x2 = 40 + Math.max(0, vIdx) * 70;
                    return (
                      <line
                        key={i}
                        x1={x1}
                        y1={40}
                        x2={x2}
                        y2={40}
                        stroke={e.suspicious ? "#C4234F" : "#8D99A8"}
                        strokeWidth={2}
                      />
                    );
                  })}
                  {comparedCase.ring_snapshot.nodes.map((n, i) => (
                    <circle key={n.id} cx={40 + i * 70} cy={40} r={9} fill="#2F6FB0" stroke="#FAFBFC" strokeWidth={2} />
                  ))}
                </svg>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
