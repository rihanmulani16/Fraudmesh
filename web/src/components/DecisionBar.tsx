import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Snowflake } from "lucide-react";
import { API_BASE_URL, roleHeaders } from "../api/client";
import { useConsoleStore } from "../store/useConsoleStore";
import type { components } from "../types/api.generated";

type Ring = components["schemas"]["Ring"];
type Action = components["schemas"]["DecisionCreateRequest"]["action"];

const QUICK_REASONS: Record<Action, string[]> = {
  freeze: [
    "Rapid cross-bank pass-through (>90% outflow under 6m); freeze mule accounts.",
    "Shared device fingerprint across banks with terminal cash-out pattern.",
  ],
  escalate: [
    "Cross-bank layering pattern spanning multiple institutions; escalate to FIU.",
    "High ring velocity and split transfers warrant senior investigator review.",
  ],
  dismiss: [
    "Verified legitimate family/SME split transfer matching benign precedent.",
    "Counterparty KYC and historical behavior confirm non-fraud activity.",
  ],
};

export const DecisionBar: React.FC<{ ring: Ring }> = ({ ring }) => {
  const { session } = useConsoleStore();
  const [selectedAction, setSelectedAction] = useState<Action>(ring.model_recommendation.action);
  const [reason, setReason] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const qc = useQueryClient();

  const mut = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/rings/${ring.ring_id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...roleHeaders() },
        body: JSON.stringify({
          analyst_id: session.analystId || "u_asha",
          action: selectedAction,
          reason: reason.trim(),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.detail?.message || err?.message || "Failed to save decision");
      }
      return res.json();
    },
    onSuccess: (dec) => {
      setErrMsg(null);
      const verb =
        dec.action === "freeze"
          ? `Freeze order logged for ${ring.members.length} ring accounts.`
          : dec.action === "escalate"
          ? "Escalated to team."
          : "Dismissed alert.";
      setToast(verb);
      setReason("");
      qc.invalidateQueries({ queryKey: ["ring", ring.ring_id] });
      qc.invalidateQueries({ queryKey: ["rings"] });
      qc.invalidateQueries({ queryKey: ["decisions-all"] });
      qc.invalidateQueries({ queryKey: ["rings-home"] });
    },
    onError: (err: Error) => {
      setToast(null);
      setErrMsg(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 10) {
      setErrMsg("Enter at least 10 characters (or click a quick rationale chip below) before saving.");
      return;
    }
    setErrMsg(null);
    mut.mutate();
  };

  const actionBtn = (act: Action, label: string) => (
    <button
      type="button"
      onClick={() => {
        setSelectedAction(act);
        setErrMsg(null);
      }}
      className={`control-btn border px-3.5 py-1.5 text-[13px] font-medium transition-colors inline-flex items-center gap-1.5 ${
        selectedAction === act
          ? act === "freeze"
            ? "border-alert bg-alert text-surface"
            : "border-ink bg-ink text-surface"
          : "border-rule bg-paper text-ink hover:bg-[#DCE2EA]"
      }`}
    >
      {act === "freeze" && <Snowflake className="h-3.5 w-3.5" />}
      <span>{label}</span>
    </button>
  );

  const trimmedLen = reason.trim().length;

  return (
    <div className="sticky bottom-0 z-20 border-t border-rule bg-surface px-6 py-3 shadow-[0_-4px_16px_rgba(22,32,46,0.06)]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {actionBtn("freeze", "Freeze account")}
          {actionBtn("escalate", "Escalate to team")}
          {actionBtn("dismiss", "Dismiss alert")}
          <span className="ml-1 text-[12px] text-ink-soft">
            Model recommends: <strong className="text-ink capitalize">{ring.model_recommendation.action}</strong> (
            {Math.round(ring.model_recommendation.confidence * 100)}%). Signed as{" "}
            <strong className="font-mono text-ink">{session.analystId}</strong>.
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 min-w-[300px] max-w-[560px] items-center gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Rationale required (min 10 chars, or pick chip below)..."
              aria-label="Decision rationale"
              className="w-full rounded-[2px] border border-rule bg-paper px-3 py-1.5 pr-14 text-[13px] text-ink"
            />
            <span
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] tabular-nums ${
                trimmedLen >= 10 ? "text-safe" : "text-ink-soft"
              }`}
            >
              {trimmedLen}/10
            </span>
          </div>
          <button
            type="submit"
            disabled={mut.isPending}
            className="control-btn border border-ink bg-ink px-4 py-1.5 text-[13px] font-medium text-surface disabled:opacity-40"
          >
            {mut.isPending ? "Saving..." : `Save ${selectedAction}`}
          </button>
        </form>
      </div>

      <div className="mx-auto mt-1.5 flex max-w-[1440px] flex-wrap items-center gap-2 text-[11px]">
        <span className="text-ink-soft">Quick rationale:</span>
        {QUICK_REASONS[selectedAction].map((qr) => (
          <button
            key={qr}
            type="button"
            onClick={() => {
              setReason(qr);
              setErrMsg(null);
            }}
            className="control-btn border border-rule bg-paper px-2 py-0.5 text-ink-soft hover:border-ink hover:text-ink"
          >
            {qr.slice(0, 48)}...
          </button>
        ))}
      </div>

      {toast && (
        <div className="mx-auto mt-1.5 flex max-w-[1440px] items-center gap-3 text-[12px] font-medium text-safe">
          <span>{toast}</span>
          <Link to="/decisions" className="text-[#2F6FB0] underline">
            View in Audit &amp; Frozen Ledger →
          </Link>
        </div>
      )}
      {errMsg && <div className="mx-auto mt-1 max-w-[1440px] text-[12px] font-medium text-alert">{errMsg}</div>}
      {ring.latest_decision && (
        <div className="mx-auto mt-1 flex max-w-[1440px] flex-wrap items-center gap-2 text-[12px] text-ink-soft">
          <span>
            Latest saved: <strong className="capitalize text-ink">{ring.latest_decision.action}</strong> by{" "}
            <span className="font-mono">{ring.latest_decision.analyst_id}</span> — &ldquo;{ring.latest_decision.reason}&rdquo;
          </span>
          <Link to="/decisions" className="text-[#2F6FB0] hover:underline">
            Open Audit Ledger
          </Link>
        </div>
      )}
    </div>
  );
};
