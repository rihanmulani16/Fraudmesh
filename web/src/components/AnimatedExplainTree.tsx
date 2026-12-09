import React, { useState } from "react";
import type { components } from "../types/api.generated";
import { useConsoleStore } from "../store/useConsoleStore";

type Ring = components["schemas"]["Ring"];

interface AnimatedExplainTreeProps {
  mode: "pipeline" | "ring";
  ring?: Ring;
}

const PIPELINE_STAGES = [
  {
    id: "s1",
    x: 95,
    y: 120,
    label: "4-Dataset Digital Twin",
    sub: "IBM + PaySim + IEEE + BAF",
    color: "#2F6FB0",
    detail: "Combines IBM AML multi-bank laundering topologies, PaySim (Dirichlet α=0.5 non-IID split), IEEE-CIS device profiles, and BAF account-opening bursts.",
  },
  {
    id: "s2",
    x: 300,
    y: 65,
    label: "Local Bank GNNs",
    sub: "LayerNorm GraphSAGE",
    color: "#1F8A8A",
    detail: "Each bank trains PrivateGraphSAGE / GATv2 locally on 12 node + 6 edge features using Focal Loss (α=0.75, γ=2.0) and LayerNorm (no raw data ever leaves a bank).",
  },
  {
    id: "s3",
    x: 300,
    y: 175,
    label: "Opacus Two-Tier DP",
    sub: "Head DP-SGD + Delta Clip",
    color: "#2F7D6B",
    detail: "Tier 1 runs Opacus DP-SGD on the decoupled MLPClassifierHead; Tier 2 applies L2 clipping + Gaussian noise tracked via RDPAccountant (δ=1e-5).",
  },
  {
    id: "s4",
    x: 520,
    y: 120,
    label: "Flower Robust Server",
    sub: "Krum & Trimmed Mean",
    color: "#7A5BB5",
    detail: "Flower aggregates encrypted model weights via Krum or FedTrimmedAvg (β=0.2), neutralizing compromised banks running sign-flip or label-flip attacks.",
  },
  {
    id: "s5",
    x: 735,
    y: 65,
    label: "DH-PSI Ring Discovery",
    sub: "8-step cross-bank rings",
    color: "#C4234F",
    detail: "Salted-HMAC & commutative DH-PSI link only flagged tokens (s ≥ 0.45) to discover time-respecting multi-bank mule rings and score Ring Risk R(C).",
  },
  {
    id: "s6",
    x: 735,
    y: 175,
    label: "GNNExplainer + RAG",
    sub: "SHAP + Grounded LLM",
    color: "#B5833A",
    detail: "GNNExplainer & SHAP map into 9 fixed ReasonType codes; a zero-hallucination citation validator guards LLM text alongside 260 FAISS closed cases.",
  },
  {
    id: "s7",
    x: 945,
    y: 120,
    label: "Analyst Decision",
    sub: "Human-in-the-loop log",
    color: "#16202E",
    detail: "Investigators inspect Cytoscape clusters, 3D Flow, Money Trail, and XAI Tree, then log Freeze / Escalate / Dismiss into an immutable append-only SQL ledger.",
  },
];

export const AnimatedExplainTree: React.FC<AnimatedExplainTreeProps> = ({ mode, ring }) => {
  const { highlightReason, highlightedReasonId } = useConsoleStore();
  const [selectedStageId, setSelectedStageId] = useState<string>("s5");

  if (mode === "pipeline") {
    const edges: [number, number, string][] = [
      [0, 1, "#2F6FB0"],
      [0, 2, "#2F7D6B"],
      [1, 3, "#1F8A8A"],
      [2, 3, "#2F7D6B"],
      [3, 4, "#C4234F"],
      [3, 5, "#B5833A"],
      [4, 6, "#C4234F"],
      [5, 6, "#16202E"],
    ];
    const activeStage = PIPELINE_STAGES.find((s) => s.id === selectedStageId) ?? PIPELINE_STAGES[0];

    return (
      <div className="data-surface p-4 space-y-3 overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-ink">Interactive Architecture &amp; Objective Pipeline Tree</h3>
          <span className="text-[12px] text-ink-soft">Click any node in the tree to inspect its live engineering spec</span>
        </div>
        <svg viewBox="0 0 1050 240" className="w-full min-w-[760px]" role="img" aria-label="FraudMesh animated pipeline tree">
          <defs>
            <style>{`
              @keyframes flowDash { to { stroke-dashoffset: -36; } }
              .tree-flow { stroke-dasharray: 8 4; animation: flowDash 1.6s linear infinite; }
            `}</style>
          </defs>
          {edges.map(([u, v, col], idx) => {
            const a = PIPELINE_STAGES[u];
            const b = PIPELINE_STAGES[v];
            const cx = (a.x + b.x) / 2;
            const d = `M ${a.x + 75} ${a.y} C ${cx} ${a.y}, ${cx} ${b.y}, ${b.x - 75} ${b.y}`;
            return (
              <g key={idx}>
                <path d={d} fill="none" stroke="#CDD4DE" strokeWidth={2} />
                <path d={d} fill="none" stroke={col} strokeWidth={2.3} className="tree-flow" opacity={0.85} />
              </g>
            );
          })}
          {PIPELINE_STAGES.map((st) => {
            const isSel = selectedStageId === st.id;
            return (
              <g
                key={st.id}
                transform={`translate(${st.x - 78}, ${st.y - 28})`}
                style={{ cursor: "pointer" }}
                onClick={() => setSelectedStageId(st.id)}
              >
                <rect
                  width={156}
                  height={56}
                  rx={4}
                  fill={isSel ? "#EDF0F4" : "#FAFBFC"}
                  stroke={st.color}
                  strokeWidth={isSel ? 2.5 : 1.5}
                />
                <rect width={6} height={56} rx={2} fill={st.color} />
                <text x={15} y={24} fontSize={12} fontWeight={600} fill="#16202E">
                  {st.label}
                </text>
                <text x={15} y={42} fontSize={10} fill="#5A6677">
                  {st.sub}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="rounded-[2px] border border-rule bg-paper/60 px-4 py-2.5 text-[13px] flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong style={{ color: activeStage.color }}>{activeStage.label}:</strong>{" "}
            <span className="text-ink">{activeStage.detail}</span>
          </div>
        </div>
      </div>
    );
  }

  if (!ring) return null;
  const reasons = ring.reasons.slice(0, 4);
  const rc = ring.risk_components;

  return (
    <div className="space-y-3">
      <div className="text-[12px] text-ink-soft">
        Click any leaf reason node to highlight its exact subgraph &amp; Money Trail edges.
      </div>
      <svg viewBox="0 0 640 310" className="w-full rounded-[2px] border border-rule bg-paper/40" role="img" aria-label="Explainable ring decision tree">
        <defs>
          <style>{`
            @keyframes treePulse { to { stroke-dashoffset: -28; } }
            .xai-branch { stroke-dasharray: 6 4; animation: treePulse 2.0s linear infinite; }
          `}</style>
        </defs>

        {[
          { y: 65, title: "GNN + Flow Gate", val: `${Math.round(rc.pass_through_ratio * 100)}% pass-through`, col: "#C4234F" },
          { y: 155, title: "Cross-Bank PSI", val: `${rc.banks_spanned} banks · ${rc.federation_signals} signals`, col: "#2F6FB0" },
          { y: 245, title: "Topology & Risk", val: `Top-3 risk ${Math.round(rc.top3_account_risk * 100)}`, col: "#2F7D6B" },
        ].map((g, idx) => (
          <g key={idx}>
            <path
              d={`M 135 155 C 175 155, 175 ${g.y}, 215 ${g.y}`}
              fill="none"
              stroke={g.col}
              strokeWidth={2}
              className="xai-branch"
            />
            <rect x={215} y={g.y - 24} width={155} height={48} rx={3} fill="#FAFBFC" stroke={g.col} strokeWidth={1.5} />
            <text x={225} y={g.y - 4} fontSize={11} fontWeight={600} fill="#16202E">{g.title}</text>
            <text x={225} y={g.y + 13} fontSize={10} fill="#5A6677">{g.val}</text>
          </g>
        ))}

        <rect x={14} y={123} width={122} height={64} rx={4} fill="#16202E" />
        <text x={24} y={148} fontSize={11} fill="#CDD4DE">Ring Risk R(C)</text>
        <text x={24} y={172} fontSize={20} fontWeight={700} fill="#FAFBFC">{ring.ring_risk} / 100</text>

        {reasons.map((r, i) => {
          const ly = 42 + i * 72;
          const gateY = i === 0 ? 65 : i <= 2 ? 155 : 245;
          const active = highlightedReasonId === r.reason_id;
          return (
            <g
              key={r.reason_id}
              style={{ cursor: "pointer" }}
              onClick={() => highlightReason(active ? null : r.reason_id, r.node_ids, r.edge_ids)}
            >
              <path
                d={`M 370 ${gateY} C 395 ${gateY}, 395 ${ly}, 420 ${ly}`}
                fill="none"
                stroke={active ? "#C4234F" : "#8D99A8"}
                strokeWidth={active ? 2.6 : 1.6}
                className={active ? "xai-branch" : ""}
              />
              <rect
                x={420}
                y={ly - 25}
                width={208}
                height={50}
                rx={3}
                fill={active ? "#FFF2F5" : "#FAFBFC"}
                stroke={active ? "#C4234F" : "#CDD4DE"}
                strokeWidth={active ? 2 : 1.2}
              />
              <text x={430} y={ly - 6} fontSize={10.5} fontWeight={600} fill="#16202E">
                {r.type}
              </text>
              <text x={430} y={ly + 11} fontSize={10} fill="#5A6677">
                Weight {Math.round(r.weight * 100)}% · {r.attribution_source ?? "hybrid"}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Role Classification Decision Tree */}
      <div className="rounded-[2px] border border-rule bg-surface p-3 text-[11px]">
        <div className="font-semibold text-ink mb-1.5">Role Classification Decision Tree (Deterministic Step 6)</div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-[2px] border border-rule bg-paper/60 p-2">
            <div className="font-semibold text-[#2F6FB0]">in_deg == 0</div>
            <div className="text-ink-soft">→ Entry mule</div>
          </div>
          <div className="rounded-[2px] border border-rule bg-paper/60 p-2">
            <div className="font-semibold text-[#7A5BB5]">out_deg &ge; 2</div>
            <div className="text-ink-soft">→ Branch / splitter</div>
          </div>
          <div className="rounded-[2px] border border-rule bg-paper/60 p-2">
            <div className="font-semibold text-[#1F8A8A]">dwell &le; 30m</div>
            <div className="text-ink-soft">→ Relay mule</div>
          </div>
          <div className="rounded-[2px] border border-rule bg-paper/60 p-2">
            <div className="font-semibold text-alert">CASH_OUT / sink</div>
            <div className="text-ink-soft">→ Cash-out exit</div>
          </div>
        </div>
      </div>
    </div>
  );
};
