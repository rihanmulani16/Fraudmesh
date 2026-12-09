import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { API_BASE_URL } from "../api/client";
import { BankChip } from "../components/BankChip";
import { formatDuration, formatINR } from "../lib/format";
import type { components } from "../types/api.generated";

type CaseListResponse = components["schemas"]["CaseListResponse"];

export const CasesPage: React.FC = () => {
  const [query, setQuery] = useState("");
  const [outcome, setOutcome] = useState("");

  const { data } = useQuery<CaseListResponse>({
    queryKey: ["cases", query, outcome],
    queryFn: async () => {
      const p = new URLSearchParams();
      if (query) p.set("query", query);
      if (outcome) p.set("outcome", outcome);
      const res = await fetch(`${API_BASE_URL}/api/cases?${p.toString()}`);
      return res.json();
    },
  });

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-ink">Closed investigation cases (FAISS RAG store)</h1>
          <p className="text-[13px] text-ink-soft">
            Includes confirmed mule rings and verified false positives used for precedent matching.
          </p>
        </div>
        <div className="flex gap-2 text-[12px]">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shape, notes, reasons..."
            aria-label="Search closed cases"
            className="rounded-[2px] border border-rule bg-surface px-3 py-1.5 text-ink w-64"
          />
          <select
            aria-label="Filter outcome"
            value={outcome}
            onChange={(e) => setOutcome(e.target.value)}
            className="rounded-[2px] border border-rule bg-surface px-2.5 py-1.5 text-ink"
          >
            <option value="">All outcomes</option>
            <option value="confirmed_mule">Confirmed mule</option>
            <option value="false_positive">False positive</option>
            <option value="escalated_pending">Escalated pending</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {(data?.items ?? []).slice(0, 30).map((c) => (
          <div key={c.case_id} className="data-surface p-4 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[13px] font-semibold">{c.case_id}</span>
                <span
                  className={`control-btn px-2 py-0.5 text-[11px] font-medium ${
                    c.outcome === "false_positive" ? "bg-safe/15 text-safe" : "bg-alert/15 text-alert"
                  }`}
                >
                  {c.outcome.replace("_", " ")}
                </span>
              </div>
              <span className="tabular-nums text-[12px] text-ink-soft">
                {formatINR(c.total_value_paise)} · {formatDuration(c.median_dwell_sec)}
              </span>
            </div>
            <div className="text-[13px] font-medium text-ink">{c.shape_signature}</div>
            <p className="narrative-copy text-[14px] text-ink-soft">{c.analyst_note}</p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {c.banks.map((b) => (
                <BankChip key={b} bank={b} showName={false} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
};
