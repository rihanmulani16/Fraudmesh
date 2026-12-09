import React, { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Snowflake } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import { BankChip } from "../components/BankChip";
import { RiskBar } from "../components/RiskBar";
import { formatDuration, formatINR } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";
import type { components } from "../types/api.generated";

type RingListResponse = components["schemas"]["RingListResponse"];
type DecisionListResponse = components["schemas"]["DecisionListResponse"];

export const QueuePage: React.FC = () => {
  const { lensBank, setLensBank, resetLiveRings } = useConsoleStore();
  const [bankFilter, setBankFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [minRisk, setMinRisk] = useState(0);
  const [crossBankOnly, setCrossBankOnly] = useState(false);
  const [sort, setSort] = useState("risk_desc");

  useEffect(() => {
    resetLiveRings();
  }, [resetLiveRings]);

  const effectiveBank = bankFilter || (lensBank !== "federation" ? lensBank : "");

  const { data, isLoading } = useQuery<RingListResponse>({
    queryKey: ["rings", effectiveBank, statusFilter, minRisk, crossBankOnly, sort],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (effectiveBank) p.set("bank", effectiveBank);
      if (statusFilter) p.set("status", statusFilter);
      if (minRisk > 0) p.set("min_risk", String(minRisk));
      if (crossBankOnly) p.set("cross_bank_only", "true");
      p.set("sort", sort);
      const res = await fetch(`${API_BASE_URL}/api/rings?${p.toString()}`);
      if (!res.ok) throw new Error("Failed to load ring queue");
      return res.json();
    },
  });

  const { data: decData } = useQuery<DecisionListResponse>({
    queryKey: ["decisions-all"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/decisions`)).json(),
  });

  const latestActionByRing = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of decData?.items ?? []) {
      if (!map.has(d.ring_id)) map.set(d.ring_id, d.action);
    }
    return map;
  }, [decData]);

  const items = useMemo(() => data?.items ?? [], [data]);

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-5">
      {lensBank !== "federation" && !bankFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#2F6FB0]/40 bg-[#2F6FB0]/10 px-4 py-2 text-[13px] text-ink">
          <span>
            <strong>Bank {lensBank} lens active:</strong> showing rings touching Bank {lensBank}.
          </span>
          <button
            type="button"
            onClick={() => setLensBank("federation")}
            className="text-[12px] font-medium text-[#2F6FB0] hover:underline"
          >
            Switch back to Federation view
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-ink tracking-tight">
            {data ? `${data.total} candidate mule rings` : "Candidate mule rings"}
          </h1>
          <p className="text-[13px] text-ink-soft mt-0.5">
            Triaged by cross-bank span, rapid pass-through ratio, and federated GNN risk.{" "}
            <Link to="/decisions" className="text-[#2F6FB0] hover:underline">
              View Audit &amp; Frozen Ledger ({decData?.total ?? 0})
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <select
            aria-label="Filter by bank"
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            className="rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink"
          >
            <option value="">All banks</option>
            <option value="A">Bank A · SBI</option>
            <option value="B">Bank B · HDFC</option>
            <option value="C">Bank C · ICICI</option>
            <option value="D">Bank D · PNB</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink"
          >
            <option value="">All statuses</option>
            <option value="new">New</option>
            <option value="in_review">In review</option>
            <option value="decided">Decided</option>
          </select>

          <select
            aria-label="Minimum risk"
            value={minRisk}
            onChange={(e) => setMinRisk(Number(e.target.value))}
            className="rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink"
          >
            <option value={0}>Any risk</option>
            <option value={60}>Risk &ge; 60</option>
            <option value={80}>Risk &ge; 80</option>
          </select>

          <label className="inline-flex items-center gap-1.5 rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink">
            <input type="checkbox" checked={crossBankOnly} onChange={(e) => setCrossBankOnly(e.target.checked)} />
            Cross-bank only
          </label>

          <select
            aria-label="Sort rings"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink"
          >
            <option value="risk_desc">Sort: Highest risk</option>
            <option value="cross_bank_first">Sort: Cross-bank first</option>
            <option value="value_desc">Sort: Highest ₹ moved</option>
            <option value="newest">Sort: Newest</option>
          </select>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="data-surface h-20 animate-pulse bg-surface/60" />
          ))}
        </div>
      )}

      {!isLoading && items.length === 0 && (
        <div className="data-surface p-8 text-center text-[14px] text-ink-soft">
          No rings match the current filter. Adjust filters or inject a synthetic ring in Simulate.
        </div>
      )}

      <div className="divide-y divide-rule data-surface">
        {items.map((ring) => {
          const decidedAction = latestActionByRing.get(ring.ring_id);
          return (
            <Link
              key={ring.ring_id}
              to={`/rings/${ring.ring_id}`}
              className="block px-5 py-4 no-underline transition-colors hover:bg-paper/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-mono text-[14px] font-semibold text-ink">{ring.ring_id}</span>
                  <RiskBar value={ring.ring_risk} compact />
                  <span className="tabular-nums text-[13px] font-medium text-ink">
                    {ring.member_count} accounts
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ring.banks.map((b) => (
                      <BankChip key={b} bank={b} showName={false} />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 text-[13px]">
                  <span className="tabular-nums font-semibold text-ink">{formatINR(ring.total_value_paise)}</span>
                  <span className="tabular-nums text-ink-soft">{formatDuration(ring.duration_sec)}</span>
                  {decidedAction === "freeze" ? (
                    <span className="inline-flex items-center gap-1 control-btn bg-alert px-2.5 py-0.5 text-[12px] font-semibold text-surface">
                      <Snowflake className="h-3 w-3" /> Frozen
                    </span>
                  ) : (
                    <span
                      className={`control-btn px-2.5 py-0.5 text-[12px] font-medium ${
                        ring.status === "decided"
                          ? "bg-safe/15 text-safe"
                          : ring.status === "in_review"
                          ? "bg-caution/15 text-caution"
                          : "bg-alert/15 text-alert"
                      }`}
                    >
                      {decidedAction ? decidedAction : ring.status === "new" ? "New" : ring.status === "in_review" ? "In review" : "Decided"}
                    </span>
                  )}
                </div>
              </div>
              <p className="narrative-copy mt-1.5 text-[15px] text-ink-soft">{ring.summary}</p>
            </Link>
          );
        })}
      </div>
    </main>
  );
};
