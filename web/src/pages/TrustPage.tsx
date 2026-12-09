import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { API_BASE_URL } from "../api/client";
import type { components } from "../types/api.generated";

type TrustMetrics = components["schemas"]["TrustMetrics"];

export const TrustPage: React.FC = () => {
  const [hoveredTip, setHoveredTip] = useState<string | null>(null);
  const { data } = useQuery<TrustMetrics>({
    queryKey: ["trust-metrics"],
    queryFn: async () => (await fetch(`${API_BASE_URL}/api/metrics`)).json(),
  });

  if (!data) {
    return <div className="mx-auto max-w-[1440px] px-6 py-8 text-ink-soft">Loading evaluation evidence...</div>;
  }

  const exportMetrics = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fraudmesh_trust_evaluation.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
        <div>
          <h1 className="text-[24px] font-semibold text-ink">Evaluation evidence &amp; trust benchmarks</h1>
          <p className="text-[13px] text-ink-soft mt-1">
            Dataset: <strong>{data.dataset_provenance.primary_dataset}</strong> +{" "}
            {data.dataset_provenance.secondary_datasets.join(" + ")} (
            {data.dataset_provenance.total_accounts.toLocaleString()} accounts,{" "}
            {data.dataset_provenance.total_transactions.toLocaleString()} txns, Dirichlet α=
            {data.dataset_provenance.dirichlet_alpha}).
          </p>
        </div>
        <button
          type="button"
          onClick={exportMetrics}
          className="control-btn inline-flex items-center gap-1.5 border border-rule bg-surface px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-[#E2E7EE]"
        >
          <Download className="h-4 w-4" /> Export Metrics JSON
        </button>
      </div>

      {hoveredTip && (
        <div className="rounded-[2px] border border-rule bg-surface px-3 py-1.5 text-[12px] text-ink tabular-nums">
          <strong>Inspected point:</strong> {hoveredTip}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Chart 1: Three-Arm Ring Recall */}
        <section className="data-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">1. Cross-institution ring recall (Arms A vs B vs C)</h2>
            <div className="flex items-center gap-3 text-[11px] text-ink-soft">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#8D99A8]" /> Isolated</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#2F6FB0]" /> FedAvg</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#C4234F]" /> FraudMesh</span>
            </div>
          </div>
          <svg viewBox="0 0 480 210" className="w-full" role="img" aria-label="Three arm ring recall chart">
            {[0.25, 0.5, 0.75, 1.0].map((v) => {
              const y = 175 - v * 145;
              return (
                <g key={v}>
                  <line x1={48} x2={460} y1={y} y2={y} stroke="#CDD4DE" strokeDasharray="2,3" />
                  <text x={40} y={y + 4} textAnchor="end" fontSize={10} fill="#5A6677">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              );
            })}
            {["banks_spanned_1", "banks_spanned_2", "banks_spanned_3plus"].map((key, gIdx) => {
              const gx = 78 + gIdx * 135;
              const colors = ["#8D99A8", "#2F6FB0", "#C4234F"];
              const labels = ["1 bank", "2 banks", "3+ banks"];
              return (
                <g key={key}>
                  {data.three_arm_ring_recall.map((arm, aIdx) => {
                    const val = arm[key as "banks_spanned_1" | "banks_spanned_2" | "banks_spanned_3plus"];
                    const h = val * 145;
                    const x = gx + aIdx * 28;
                    const y = 175 - h;
                    return (
                      <g
                        key={arm.arm}
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() =>
                          setHoveredTip(`${arm.label} (${labels[gIdx]}): ${(val * 100).toFixed(1)}% recall ± ${(arm.std_dev * 100).toFixed(1)}%`)
                        }
                      >
                        <rect x={x} y={y} width={22} height={h} fill={colors[aIdx]} rx={2} />
                        <text x={x + 11} y={y - 4} textAnchor="middle" fontSize={9} fill="#16202E">
                          {Math.round(val * 100)}%
                        </text>
                      </g>
                    );
                  })}
                  <text x={gx + 38} y={194} textAnchor="middle" fontSize={11} fill="#16202E">
                    {labels[gIdx]}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="narrative-copy text-[14px] text-ink-soft">{data.chart_conclusions.ring_recall}</p>
        </section>

        {/* Chart 2: Poisoning Robustness */}
        <section className="data-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">2. Robustness under malicious bank poisoning</h2>
            <div className="flex items-center gap-3 text-[11px] text-ink-soft">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#8D99A8]" /> FedAvg</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#1F8A8A]" /> Krum</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-[1px] bg-[#C4234F]" /> Trimmed Mean</span>
            </div>
          </div>
          <svg viewBox="0 0 480 210" className="w-full" role="img" aria-label="Poisoning robustness chart">
            {[0.25, 0.5, 0.75, 1.0].map((v) => {
              const y = 175 - v * 145;
              return (
                <g key={v}>
                  <line x1={48} x2={460} y1={y} y2={y} stroke="#CDD4DE" strokeDasharray="2,3" />
                  <text x={40} y={y + 4} textAnchor="end" fontSize={10} fill="#5A6677">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              );
            })}
            {data.poisoning_robustness.map((pt, idx) => {
              const gx = 78 + idx * 135;
              const vals = [pt.fedavg_ring_recall, pt.krum_ring_recall, pt.trimmed_mean_ring_recall];
              const names = ["FedAvg", "Krum", "Trimmed Mean"];
              const colors = ["#8D99A8", "#1F8A8A", "#C4234F"];
              return (
                <g key={`${pt.attack_mode}_${idx}`}>
                  {vals.map((val, i) => {
                    const h = val * 145;
                    const x = gx + i * 28;
                    const y = 175 - h;
                    return (
                      <g
                        key={i}
                        style={{ cursor: "pointer" }}
                        onMouseEnter={() =>
                          setHoveredTip(`${names[i]} (${pt.attack_mode}, ${Math.round(pt.poisoned_fraction * 100)}% poisoned): ${(val * 100).toFixed(1)}% ring recall`)
                        }
                      >
                        <rect x={x} y={y} width={22} height={h} fill={colors[i]} rx={2} />
                        <text x={x + 11} y={y - 4} textAnchor="middle" fontSize={9} fill="#16202E">
                          {Math.round(val * 100)}%
                        </text>
                      </g>
                    );
                  })}
                  <text x={gx + 38} y={194} textAnchor="middle" fontSize={10} fill="#16202E">
                    {pt.poisoned_fraction === 0 ? "Clean" : `${Math.round(pt.poisoned_fraction * 100)}% ${pt.attack_mode}`}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="narrative-copy text-[14px] text-ink-soft">{data.chart_conclusions.poisoning}</p>
        </section>

        {/* Chart 3: Privacy Trade-off */}
        <section className="data-surface p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-semibold text-ink">3. Privacy vs. utility trade-off (DP budget ε)</h2>
            <span className="text-[11px] text-ink-soft">δ = 1e-5 · RDPAccountant</span>
          </div>
          <svg viewBox="0 0 480 210" className="w-full" role="img" aria-label="Privacy vs accuracy chart">
            {[0.25, 0.5, 0.75, 1.0].map((v) => {
              const y = 175 - v * 145;
              return (
                <g key={v}>
                  <line x1={48} x2={450} y1={y} y2={y} stroke="#CDD4DE" strokeDasharray="2,3" />
                  <text x={40} y={y + 4} textAnchor="end" fontSize={10} fill="#5A6677">
                    {Math.round(v * 100)}%
                  </text>
                </g>
              );
            })}
            <polyline
              fill="none"
              stroke="#2F6FB0"
              strokeWidth={2.5}
              points={data.privacy_tradeoff
                .map((p, i) => {
                  const x = 90 + i * (320 / Math.max(1, data.privacy_tradeoff.length - 1));
                  const y = 175 - p.ring_recall * 145;
                  return `${x},${y}`;
                })
                .join(" ")}
            />
            {data.privacy_tradeoff.map((p, i) => {
              const x = 90 + i * (320 / Math.max(1, data.privacy_tradeoff.length - 1));
              const y = 175 - p.ring_recall * 145;
              return (
                <g
                  key={p.label}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() =>
                    setHoveredTip(`${p.label} (ε=${p.epsilon ?? "∞"}): Ring Recall ${(p.ring_recall * 100).toFixed(1)}%, PR-AUC ${p.pr_auc.toFixed(2)}`)
                  }
                >
                  <circle cx={x} cy={y} r={6} fill="#C4234F" stroke="#FAFBFC" strokeWidth={2} />
                  <text x={x} y={y - 10} textAnchor="middle" fontSize={10} fill="#16202E">
                    {Math.round(p.ring_recall * 100)}%
                  </text>
                  <text x={x} y={194} textAnchor="middle" fontSize={10} fill="#5A6677">
                    {p.epsilon ? `ε=${p.epsilon}` : "No DP"}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="narrative-copy text-[14px] text-ink-soft">{data.chart_conclusions.privacy}</p>
        </section>

        {/* Chart 4: Ring Discovery Quality & Per-Bank Table */}
        <section className="data-surface p-5 space-y-3">
          <h2 className="text-[15px] font-semibold text-ink">4. Ring discovery quality &amp; per-bank recall uplift</h2>
          <div className="grid grid-cols-4 gap-2 text-center border border-rule p-2.5 bg-paper/50">
            <div>
              <div className="text-[11px] text-ink-soft">Ring F1</div>
              <div className="tabular-nums text-[16px] font-semibold">{(data.ring_discovery_quality.f1 * 100).toFixed(1)}%</div>
            </div>
            <div>
              <div className="text-[11px] text-ink-soft">Louvain Ablation</div>
              <div className="tabular-nums text-[16px] font-semibold text-ink-soft">
                {(data.ring_discovery_quality.louvain_ablation_f1 * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-ink-soft">Member Purity</div>
              <div className="tabular-nums text-[16px] font-semibold">
                {(data.ring_discovery_quality.member_purity * 100).toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-[11px] text-ink-soft">Median TTD</div>
              <div className="tabular-nums text-[16px] font-semibold">
                {Math.round(data.ring_discovery_quality.median_time_to_detect_sec)}s
              </div>
            </div>
          </div>

          <table className="w-full text-left text-[12px] border-collapse">
            <thead>
              <tr className="border-b border-rule text-ink-soft">
                <th className="py-1.5">Bank</th>
                <th className="py-1.5 text-right">Fraud rate</th>
                <th className="py-1.5 text-right">Isolated Recall</th>
                <th className="py-1.5 text-right">FraudMesh Recall</th>
                <th className="py-1.5 text-right">PR-AUC</th>
              </tr>
            </thead>
            <tbody>
              {data.per_bank_account_metrics.map((m) => (
                <tr key={m.bank} className="border-b border-rule/60">
                  <td className="py-1.5 font-medium">
                    Bank {m.bank} ({m.bank_name})
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{(m.fraud_rate * 100).toFixed(2)}%</td>
                  <td className="py-1.5 text-right tabular-nums text-ink-soft">{(m.isolated_recall * 100).toFixed(1)}%</td>
                  <td className="py-1.5 text-right tabular-nums font-semibold text-safe">
                    {(m.fraudmesh_recall * 100).toFixed(1)}%
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{m.fraudmesh_pr_auc.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="narrative-copy text-[14px] text-ink-soft">{data.chart_conclusions.discovery_quality}</p>
        </section>
      </div>
    </main>
  );
};
