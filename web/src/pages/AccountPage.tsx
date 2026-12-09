import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import { BankChip } from "../components/BankChip";
import { RiskBar } from "../components/RiskBar";
import { formatDuration, formatINR } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";
import type { components } from "../types/api.generated";

type AccountDetail = components["schemas"]["AccountDetail"];

export const AccountPage: React.FC = () => {
  const { accountId = "" } = useParams();
  const { lensBank } = useConsoleStore();
  const { data } = useQuery<AccountDetail>({
    queryKey: ["account-page", accountId, lensBank],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/accounts/${accountId}?perspective_bank=${lensBank}`);
      if (!res.ok) throw new Error("Account not found");
      return res.json();
    },
  });

  if (!data) {
    return <div className="mx-auto max-w-[960px] px-6 py-8 text-ink-soft">Loading account...</div>;
  }

  return (
    <main className="mx-auto max-w-[960px] px-6 py-6 space-y-5">
      <Link to="/queue" className="inline-flex items-center gap-1 text-[13px] text-[#2F6FB0] no-underline hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to queue
      </Link>
      <div className="data-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-[20px] font-semibold">{data.account_token}</h1>
            <BankChip bank={data.bank} />
          </div>
          <RiskBar value={data.risk * 100} />
        </div>
        <div className="grid grid-cols-3 gap-4 border-y border-rule py-3 text-[13px]">
          <div>
            <div className="text-ink-soft">Inflow</div>
            <div className="tabular-nums font-semibold">{formatINR(data.in_paise)}</div>
          </div>
          <div>
            <div className="text-ink-soft">Outflow</div>
            <div className="tabular-nums font-semibold">{formatINR(data.out_paise)}</div>
          </div>
          <div>
            <div className="text-ink-soft">Median dwell</div>
            <div className="tabular-nums font-semibold">{formatDuration(data.median_dwell_sec)}</div>
          </div>
        </div>
        <div>
          <div className="text-[13px] font-semibold mb-2">Linked Rings</div>
          <div className="flex flex-wrap gap-2">
            {data.ring_ids.map((rid) => (
              <Link
                key={rid}
                to={`/rings/${rid}`}
                className="control-btn border border-rule bg-paper px-3 py-1 font-mono text-[12px] text-[#2F6FB0] no-underline"
              >
                {rid}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
};
