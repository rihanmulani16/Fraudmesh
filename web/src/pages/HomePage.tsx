import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, Shield, Network, Lock, Cpu, GitBranch, Sparkles, Server } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import { AnimatedExplainTree } from "../components/AnimatedExplainTree";
import { BankChip } from "../components/BankChip";
import { Mesh3DScene } from "../components/Mesh3DScene";
import { formatINR } from "../lib/format";
import type { components } from "../types/api.generated";

type TrustMetrics = components["schemas"]["TrustMetrics"];
type RingListResponse = components["schemas"]["RingListResponse"];

export const HomePage: React.FC = () => {
  const { data: metrics } = useQuery<TrustMetrics>({
    queryKey: ["trust-metrics"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/metrics`)).json(),
  });

  const { data: rings } = useQuery<RingListResponse>({
    queryKey: ["rings-home"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/rings`)).json(),
  });

  const armC = metrics?.three_arm_ring_recall.find((a) => a.arm === "C_fraudmesh_robust_dp");
  const armA = metrics?.three_arm_ring_recall.find((a) => a.arm === "A_isolated");
  const totalValuePaise = (rings?.items ?? []).reduce((acc, r) => acc + r.total_value_paise, 0);
  const topRingId = rings?.items?.[0]?.ring_id ?? "R-0001";

  const objectives = [
    {
      icon: Lock,
      title: "Privacy-Preserving UPI Framework",
      detail: "Salted-HMAC & Curve25519 DH-PSI linkage exchanges only pseudonymous risk tokens; raw PII never leaves bank boundaries.",
      stat: "0 raw PII shared",
      to: `/rings/${topRingId}`,
    },
    {
      icon: Network,
      title: "Cross-Bank Mule Ring Detection",
      detail: "Federation Ring Registry discovers 2-bank & 3+-bank layering chains invisible to isolated bank systems.",
      stat: armC ? `${Math.round(armC.banks_spanned_3plus * 100)}% 3+ bank recall` : "Cross-bank discovery",
      to: "/queue",
    },
    {
      icon: Server,
      title: "Multi-Bank Digital Twin Environment",
      detail: "Non-IID Dirichlet (α=0.5) partition across SBI, HDFC, ICICI & PNB with planted ground-truth topologies.",
      stat: metrics ? `${metrics.dataset_provenance.num_banks} simulated banks` : "4 simulated banks",
      to: "/simulate",
    },
    {
      icon: Cpu,
      title: "Local Graph Neural Network Training",
      detail: "Per-bank LayerNorm GraphSAGE & GATv2 models trained with Focal Loss exclusively on local transaction subgraphs.",
      stat: "12 node + 6 edge feats",
      to: `/rings/${topRingId}`,
    },
    {
      icon: GitBranch,
      title: "Byzantine-Robust Federated Learning",
      detail: "Flower aggregation via Krum & FedTrimmedAvg defends against compromised participants sending poisoned updates.",
      stat: "FedAvg vs Krum/Trim",
      to: "/trust",
    },
    {
      icon: Shield,
      title: "Two-Tier Opacus Differential Privacy",
      detail: "Opacus DP-SGD on decoupled classifier head + L2 delta clipping & Gaussian noise tracked via RDPAccountant.",
      stat: "Tunable ε budget",
      to: "/trust",
    },
    {
      icon: Sparkles,
      title: "Explainable AI & Grounded RAG",
      detail: "GNNExplainer + SHAP + citation-validated narrative + D3 Money Trail + FAISS closed-case retrieval.",
      stat: "100% cited reasons",
      to: `/rings/${topRingId}`,
    },
  ];

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-7 space-y-8">
      {/* Hero Section with Live 3D WebGL Federation Mesh */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-[2px] border border-rule bg-surface px-3 py-1 text-[12px] font-medium text-ink-soft">
            <span className="h-2 w-2 rounded-full bg-safe" />
            Privacy-Preserving Federated Graph Intelligence · UPI AML
          </div>
          <h1 className="text-[32px] leading-[1.15] font-semibold tracking-tight text-ink">
            See cross-bank mule rings without ever pooling customer data.
          </h1>
          <p className="narrative-copy text-[16px] text-ink-soft">
            FraudMesh unites per-bank Graph Neural Networks, Opacus Differential Privacy, Byzantine-robust Flower aggregation,
            and explainable money-trail forensics inside an interactive multi-bank Digital Twin.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              to="/queue"
              className="control-btn inline-flex items-center gap-2 bg-ink px-4 py-2.5 text-[13px] font-medium text-surface no-underline hover:opacity-90"
            >
              <span>Open Ring Queue ({rings?.total ?? 0})</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to={`/rings/${topRingId}`}
              className="control-btn inline-flex items-center gap-2 border border-rule bg-surface px-4 py-2.5 text-[13px] font-medium text-ink no-underline hover:bg-[#E2E7EE]"
            >
              <span>Inspect Top Ring ({topRingId})</span>
            </Link>
            <Link
              to="/simulate"
              className="control-btn inline-flex items-center gap-2 border border-rule bg-surface px-4 py-2.5 text-[13px] font-medium text-[#2F6FB0] no-underline hover:bg-[#E2E7EE]"
            >
              <span>Launch Digital Twin</span>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-7">
          <Mesh3DScene mode="federation" height={380} />
        </div>
      </section>

      {/* Live KPI Strip */}
      <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="data-surface p-4">
          <div className="text-[12px] text-ink-soft">3+-Bank Ring Recall</div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-[24px] font-semibold text-safe">
              {armC ? `${Math.round(armC.banks_spanned_3plus * 100)}%` : "—"}
            </span>
            <span className="text-[12px] text-ink-soft">
              vs {armA ? `${Math.round(armA.banks_spanned_3plus * 100)}%` : "—"} isolated
            </span>
          </div>
        </div>
        <div className="data-surface p-4">
          <div className="text-[12px] text-ink-soft">Active Candidate Rings</div>
          <div className="mt-1 text-[24px] font-semibold tabular-nums text-ink">{rings?.total ?? "—"}</div>
        </div>
        <div className="data-surface p-4">
          <div className="text-[12px] text-ink-soft">Flagged Flow Volume</div>
          <div className="mt-1 text-[24px] font-semibold tabular-nums text-alert">{formatINR(totalValuePaise)}</div>
        </div>
        <div className="data-surface p-4">
          <div className="text-[12px] text-ink-soft">Twin Accounts / Txns</div>
          <div className="mt-1 text-[20px] font-semibold tabular-nums text-ink">
            {metrics
              ? `${(metrics.dataset_provenance.total_accounts / 1000).toFixed(1)}k / ${(metrics.dataset_provenance.total_transactions / 1000).toFixed(1)}k`
              : "—"}
          </div>
        </div>
        <div className="data-surface p-4">
          <div className="text-[12px] text-ink-soft">Ring Discovery F1</div>
          <div className="mt-1 text-[24px] font-semibold tabular-nums text-ink">
            {metrics ? `${(metrics.ring_discovery_quality.f1 * 100).toFixed(1)}%` : "—"}
          </div>
        </div>
      </section>

      {/* Animated Pipeline Tree */}
      <section>
        <AnimatedExplainTree mode="pipeline" />
      </section>

      {/* 7 Objectives Fulfillment Matrix */}
      <section className="space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-[20px] font-semibold text-ink">System Objectives Coverage</h2>
            <p className="text-[13px] text-ink-soft">Every architectural requirement is live, measurable, and inspectable below.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {objectives.map((obj) => {
            const Icon = obj.icon;
            return (
              <Link
                key={obj.title}
                to={obj.to}
                className="data-surface group p-4 no-underline transition-all hover:border-ink hover:shadow-sm flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <Icon className="h-4 w-4 text-[#2F6FB0]" />
                    <span className="rounded-[2px] bg-safe/10 px-2 py-0.5 text-[11px] font-medium text-safe tabular-nums">
                      {obj.stat}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-[14px] font-semibold text-ink group-hover:text-[#2F6FB0]">{obj.title}</h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{obj.detail}</p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-[#2F6FB0]">
                  Explore module <ArrowRight className="h-3 w-3" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4-Dataset Hybrid Benchmark Provenance */}
      {metrics && (
        <section className="data-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-ink">Hybrid 4-Dataset Benchmark &amp; Non-IID Bank Skew</h2>
              <p className="text-[12px] text-ink-soft">{metrics.dataset_provenance.primary_dataset}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {metrics.dataset_provenance.secondary_datasets.map((ds) => (
                <span key={ds} className="rounded-[2px] border border-rule bg-paper px-2.5 py-1 text-[11px] font-medium text-ink">
                  {ds}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {Object.entries(metrics.dataset_provenance.bank_fraud_rates).map(([b, rate]) => (
              <div key={b} className="rounded-[2px] border border-rule bg-paper/50 p-3 space-y-1.5">
                <div className="flex items-center justify-between">
                  <BankChip bank={b} />
                  <span className="tabular-nums text-[12px] font-semibold text-ink">{(rate * 100).toFixed(2)}% fraud</span>
                </div>
                <div className="h-1.5 w-full rounded-[2px] bg-[#DCE2EA] overflow-hidden">
                  <div className="h-full bg-[#2F6FB0]" style={{ width: `${Math.min(100, Math.max(8, rate * 1800))}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};
