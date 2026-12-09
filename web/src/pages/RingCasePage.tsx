import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Box, Download, Eye, Share2, Snowflake } from "lucide-react";
import { API_BASE_URL, roleHeaders } from "../api/client";
import { AccountDrawer } from "../components/AccountDrawer";
import { BankChip } from "../components/BankChip";
import { DecisionBar } from "../components/DecisionBar";
import { EvidencePanel } from "../components/EvidencePanel";
import { Mesh3DScene } from "../components/Mesh3DScene";
import { MoneyTrail } from "../components/MoneyTrail";
import { RiskBar } from "../components/RiskBar";
import { TransactionGraph } from "../components/TransactionGraph";
import { formatDuration, formatINR } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";
import type { components } from "../types/api.generated";

type Ring = components["schemas"]["Ring"];
type RingLensView = components["schemas"]["RingLensView"];
type CaseListResponse = components["schemas"]["CaseListResponse"];

export const RingCasePage: React.FC = () => {
  const { ringId = "" } = useParams();
  const [graphMode, setGraphMode] = useState<"2d" | "3d">("2d");
  const { role, lensBank, timeScrubRatio, setTimeScrubRatio, groundTruthVisible, toggleGroundTruth } =
    useConsoleStore();

  const { data: ring, isLoading } = useQuery<Ring>({
    queryKey: ["ring", ringId, role],
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/rings/${ringId}`, { headers: roleHeaders() });
      if (!res.ok) throw new Error("Ring not found");
      return res.json();
    },
  });

  const { data: lens } = useQuery<RingLensView>({
    queryKey: ["ring-lens", ringId, lensBank],
    enabled: Boolean(ring),
    queryFn: async () => {
      const res = await fetch(`${API_BASE_URL}/api/rings/${ringId}/lens?bank=${lensBank}`);
      if (!res.ok) throw new Error("Lens fetch failed");
      return res.json();
    },
  });

  const { data: casesData } = useQuery<CaseListResponse>({
    queryKey: ["cases-all"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/cases`)).json(),
  });

  if (isLoading || !ring) {
    return (
      <div className="mx-auto max-w-[1440px] px-6 py-8">
        <div className="data-surface h-96 animate-pulse" />
      </div>
    );
  }

  const durSec = Math.max(
    60,
    Math.round((new Date(ring.window.end).getTime() - new Date(ring.window.start).getTime()) / 1000)
  );

  const exportDossier = () => {
    const blob = new Blob([JSON.stringify(ring, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fraudmesh_dossier_${ring.ring_id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] flex flex-col">
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-5 space-y-5">
        {ring.latest_decision?.action === "freeze" && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-alert bg-alert/10 px-4 py-2 text-[13px] text-ink">
            <span className="inline-flex items-center gap-2 font-medium">
              <Snowflake className="h-4 w-4 text-alert" />
              Freeze decision active ({ring.latest_decision.analyst_id}): &ldquo;{ring.latest_decision.reason}&rdquo;
            </span>
            <Link to="/decisions" className="text-[12px] font-medium text-[#2F6FB0] hover:underline">
              View in Audit Ledger →
            </Link>
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/queue" className="inline-flex items-center gap-1 text-[13px] text-[#2F6FB0] no-underline hover:underline">
                <ArrowLeft className="h-3.5 w-3.5" /> Queue
              </Link>
              <span className="font-mono text-[18px] font-semibold text-ink">{ring.ring_id}</span>
              <RiskBar value={ring.ring_risk} />
              <span className="tabular-nums text-[13px] text-ink-soft">
                {ring.members.length} accounts · {ring.banks.length} bank{ring.banks.length > 1 ? "s" : ""} ·{" "}
                {formatINR(ring.risk_components.total_value_paise)} · {formatDuration(durSec)}
              </span>
              <div className="flex gap-1">
                {ring.banks.map((b) => (
                  <BankChip key={b} bank={b} showName={false} />
                ))}
              </div>
            </div>
            <p className="narrative-copy text-[17px] text-ink">&ldquo;{ring.summary}&rdquo;</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-[6px] border border-rule bg-surface p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setGraphMode("2d")}
                className={`inline-flex items-center gap-1 rounded-[4px] px-2.5 py-1 font-medium ${
                  graphMode === "2d" ? "bg-ink text-surface" : "text-ink-soft hover:text-ink"
                }`}
              >
                <Share2 className="h-3.5 w-3.5" /> 2D Clusters
              </button>
              <button
                type="button"
                onClick={() => setGraphMode("3d")}
                className={`inline-flex items-center gap-1 rounded-[4px] px-2.5 py-1 font-medium ${
                  graphMode === "3d" ? "bg-ink text-surface" : "text-ink-soft hover:text-ink"
                }`}
              >
                <Box className="h-3.5 w-3.5" /> 3D Flow
              </button>
            </div>

            <label className="flex items-center gap-2 text-[12px] text-ink-soft">
              <span>Timeline:</span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={timeScrubRatio}
                onChange={(e) => setTimeScrubRatio(Number(e.target.value))}
                aria-label="Chronological transaction scrub"
              />
              <span className="tabular-nums w-9">{Math.round(timeScrubRatio * 100)}%</span>
            </label>

            <button
              type="button"
              onClick={exportDossier}
              className="control-btn inline-flex items-center gap-1.5 border border-rule bg-surface px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-[#E2E7EE]"
            >
              <Download className="h-3.5 w-3.5" /> Dossier
            </button>

            {role === "evaluator" && (
              <button
                type="button"
                onClick={toggleGroundTruth}
                className={`control-btn inline-flex items-center gap-1.5 border px-3 py-1.5 text-[12px] font-medium ${
                  groundTruthVisible ? "border-safe bg-safe/15 text-safe" : "border-rule bg-surface text-ink"
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{groundTruthVisible ? "Ground truth on" : "Reveal ground truth"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            {graphMode === "2d" ? (
              <TransactionGraph ring={ring} lens={lens ?? null} />
            ) : (
              <Mesh3DScene mode="ring" ring={ring} height={410} />
            )}
          </div>
          <div className="lg:col-span-6">
            <EvidencePanel ring={ring} cases={casesData?.items ?? []} />
          </div>
        </div>

        <MoneyTrail ring={ring} />
      </main>

      <DecisionBar ring={ring} />
      <AccountDrawer />
    </div>
  );
};
