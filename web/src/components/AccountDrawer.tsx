import React from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Lock, Snowflake } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import { BankChip } from "./BankChip";
import { RiskBar } from "./RiskBar";
import { formatDuration, formatINR } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";
import type { components } from "../types/api.generated";

type AccountDetail = components["schemas"]["AccountDetail"];
type DecisionListResponse = components["schemas"]["DecisionListResponse"];

export const AccountDrawer: React.FC = () => {
  const { drawerAccountToken, lensBank, closeDrawer } = useConsoleStore();

  const { data, isLoading } = useQuery<AccountDetail>({
    queryKey: ["account", drawerAccountToken, lensBank],
    enabled: Boolean(drawerAccountToken),
    queryFn: async () => {
      const res = await fetch(
        `${API_BASE_URL}/api/accounts/${drawerAccountToken}?perspective_bank=${lensBank}`
      );
      if (!res.ok) throw new Error("Failed to load account");
      return res.json();
    },
  });

  const { data: decData } = useQuery<DecisionListResponse>({
    queryKey: ["decisions-all"],
    enabled: Boolean(drawerAccountToken),
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/decisions`)).json(),
  });

  if (!drawerAccountToken) return null;

  const accountDecision = data
    ? decData?.items.find((d) => data.ring_ids.includes(d.ring_id))
    : undefined;

  return (
    <aside
      aria-label="Account inspection drawer"
      className="fixed inset-y-0 right-0 z-40 w-[380px] max-w-full border-l border-rule bg-surface shadow-[0_8px_30px_rgba(22,32,46,0.12)] flex flex-col"
    >
      <div className="flex items-center justify-between border-b border-rule px-4 py-3">
        <div>
          <div className="font-mono text-[14px] font-semibold text-ink">{drawerAccountToken}</div>
          <div className="text-[12px] text-ink-soft">Account risk &amp; attribution</div>
        </div>
        <button
          type="button"
          aria-label="Close account drawer"
          onClick={closeDrawer}
          className="control-btn p-1 text-ink-soft hover:bg-paper hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13px]">
        {isLoading && <div className="text-ink-soft">Loading account details...</div>}
        {data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <BankChip bank={data.bank} />
              <div className="flex items-center gap-1.5">
                {accountDecision?.action === "freeze" && (
                  <span className="inline-flex items-center gap-1 rounded-[2px] bg-alert px-2 py-0.5 text-[11px] font-semibold text-surface">
                    <Snowflake className="h-3 w-3" /> FROZEN
                  </span>
                )}
                <span className="capitalize rounded-[2px] border border-rule bg-paper px-2 py-0.5 text-[12px]">
                  Role: {data.role.replace("_", "-")}
                </span>
              </div>
            </div>

            {data.privacy_redacted && (
              <div className="flex items-start gap-2 rounded-[2px] border border-[#2F6FB0]/40 bg-[#2F6FB0]/10 p-2.5 text-[12px] text-ink">
                <Lock className="h-4 w-4 shrink-0 text-[#2F6FB0] mt-0.5" />
                <span>
                  External bank account under Bank {lensBank} lens. Raw transactions and internal SHAP features are redacted.
                </span>
              </div>
            )}

            <div className="space-y-2 border-y border-rule py-3">
              <div className="flex items-center justify-between">
                <span className="text-ink-soft">Global federation risk</span>
                <RiskBar value={data.risk * 100} />
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-ink-soft">Local bank-only risk</span>
                <span className="tabular-nums font-medium">{Math.round(data.local_risk * 100)}</span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-ink-soft">Inflow / Outflow</span>
                <span className="tabular-nums font-medium">
                  {formatINR(data.in_paise)} / {formatINR(data.out_paise)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-ink-soft">Median dwell</span>
                <span className="tabular-nums font-medium">{formatDuration(data.median_dwell_sec)}</span>
              </div>
            </div>

            {data.federation_flags.length > 0 && (
              <div>
                <div className="text-[12px] font-semibold text-ink mb-1.5">Other-bank signals</div>
                <div className="flex flex-wrap gap-1.5">
                  {data.federation_flags.map((f) => (
                    <span key={f} className="rounded-[2px] bg-alert/10 px-2 py-1 text-[11px] font-medium text-alert">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {data.feature_attributions.length > 0 && (
              <div>
                <div className="text-[12px] font-semibold text-ink mb-2">Top SHAP feature attributions</div>
                <div className="space-y-2">
                  {data.feature_attributions.map((fa) => (
                    <div key={fa.feature_name}>
                      <div className="flex justify-between text-[12px]">
                        <span className="text-ink-soft">{fa.feature_name}</span>
                        <span className="tabular-nums font-medium">+{fa.shap_value.toFixed(2)}</span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-[2px] bg-paper overflow-hidden">
                        <div
                          className="h-full bg-alert"
                          style={{ width: `${Math.min(100, Math.round(fa.shap_value * 220))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="text-[12px] font-semibold text-ink mb-1.5">Connected counterparties</div>
              <ul className="space-y-1.5">
                {data.neighbors.map((nb) => (
                  <li key={nb.account_token} className="flex items-center justify-between border border-rule px-2.5 py-1.5 rounded-[2px]">
                    <span className="font-mono text-[11px]">{nb.account_token} (Bank {nb.bank})</span>
                    <span className="tabular-nums text-[12px]">{formatINR(nb.total_paise)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
