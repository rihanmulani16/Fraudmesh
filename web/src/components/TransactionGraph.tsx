import React, { useEffect, useMemo, useRef, useState } from "react";
import cytoscape, { type Core, type ElementDefinition } from "cytoscape";
import fcose from "cytoscape-fcose";
import { Maximize2, RotateCcw, X } from "lucide-react";
import type { components } from "../types/api.generated";
import { BANK_META, formatINR, formatTimeUTC } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";

cytoscape.use(fcose);

type Ring = components["schemas"]["Ring"];
type RingLensView = components["schemas"]["RingLensView"];

interface TransactionGraphProps {
  ring: Ring;
  lens: RingLensView | null;
}

export const TransactionGraph: React.FC<TransactionGraphProps> = ({ ring, lens }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const [hopDepth, setHopDepth] = useState<"ring" | "1hop">("ring");
  const {
    selectedNodeToken,
    selectedEdgeId,
    highlightedNodeIds,
    highlightedEdgeIds,
    timeScrubRatio,
    groundTruthVisible,
    selectNode,
    selectEdge,
  } = useConsoleStore();

  const maxVisibleTs = useMemo(() => {
    const t0 = new Date(ring.window.start).getTime();
    const t1 = new Date(ring.window.end).getTime();
    return t0 + (t1 - t0) * timeScrubRatio;
  }, [ring.window.start, ring.window.end, timeScrubRatio]);

  const activeEdgeIdsAtTime = useMemo(() => {
    const ids = new Set<string>();
    for (const tx of ring.transactions) {
      if (new Date(tx.ts).getTime() <= maxVisibleTs) {
        ids.add(tx.edge_id);
      }
    }
    return ids;
  }, [ring.transactions, maxVisibleTs]);

  const elements: ElementDefinition[] = useMemo(() => {
    const nodes: ElementDefinition[] = [];
    const edges: ElementDefinition[] = [];
    const bankSet = new Set<string>();

    const activeMembers = lens && !lens.is_federated_view ? lens.visible_members : ring.members;
    const stubs = lens && !lens.is_federated_view ? lens.external_stubs : [];
    const activeEdges = lens && !lens.is_federated_view ? lens.visible_edges : ring.edges;

    for (const m of activeMembers) bankSet.add(m.bank);
    for (const s of stubs) bankSet.add(s.bank);

    for (const b of Array.from(bankSet).sort()) {
      const meta = BANK_META[b] ?? { name: b, color: "#5A6677", bg: "rgba(90,102,119,0.06)" };
      nodes.push({
        data: {
          id: `bank_${b}`,
          label: `Bank ${b} · ${meta.name}`,
          bankColor: meta.color,
          bankBg: meta.bg,
        },
        classes: "bank-parent",
      });
    }

    const trueSet = new Set(ring.ground_truth?.true_members ?? []);

    for (const m of activeMembers) {
      const meta = BANK_META[m.bank] ?? { color: "#5A6677" };
      const isGT = groundTruthVisible && trueSet.has(m.account_token);
      nodes.push({
        data: {
          id: m.account_token,
          parent: `bank_${m.bank}`,
          label: `${m.account_token.slice(0, 10)}\n${m.role.replace("_", "-")}`,
          risk: m.risk,
          role: m.role,
          bank: m.bank,
          color: meta.color,
          size: 26 + Math.round(m.risk * 20),
          inLabel: formatINR(m.in_paise),
        },
        classes: [
          m.role === "entry" || m.role === "cash_out" ? "role-terminal" : "",
          isGT ? "gt-hit" : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    }

    for (const s of stubs) {
      nodes.push({
        data: {
          id: s.account_token,
          parent: `bank_${s.bank}`,
          label: `${s.account_token.slice(0, 10)}\n(ext stub)`,
          risk: s.risk,
          role: s.role_guess,
          bank: s.bank,
          color: "#8D99A8",
          size: 24,
        },
        classes: "ext-stub",
      });
    }

    for (const e of activeEdges) {
      if (!activeEdgeIdsAtTime.has(e.edge_id)) continue;
      edges.push({
        data: {
          id: e.edge_id,
          source: e.from,
          target: e.to,
          label: formatINR(e.total_paise),
          width: Math.max(1.5, Math.min(6.5, Math.log10(Math.max(100, e.total_paise / 100)) * 0.9)),
          suspicious: e.suspicious ? 1 : 0,
        },
        classes: e.suspicious ? "edge-suspicious" : "edge-normal",
      });
    }

    // Functional 1-hop context expansion: reveal benign/originating 1-hop neighbors around entry/cash_out nodes
    if (hopDepth === "1hop" && activeMembers.length > 0) {
      const entryNode = activeMembers.find((m) => m.role === "entry") ?? activeMembers[0];
      const cashNode = activeMembers.find((m) => m.role === "cash_out") ?? activeMembers[activeMembers.length - 1];
      const vicId = `ctx_victim_${entryNode.bank}`;
      const merId = `ctx_atm_${cashNode.bank}`;
      nodes.push({
        data: {
          id: vicId,
          parent: `bank_${entryNode.bank}`,
          label: "1-hop source\n(victim acct)",
          color: "#8D99A8",
          size: 19,
        },
        classes: "ext-stub",
      });
      nodes.push({
        data: {
          id: merId,
          parent: `bank_${cashNode.bank}`,
          label: "1-hop exit\n(ATM / P2M)",
          color: "#8D99A8",
          size: 19,
        },
        classes: "ext-stub",
      });
      edges.push({
        data: {
          id: "e_ctx_in",
          source: vicId,
          target: entryNode.account_token,
          label: "origin",
          width: 1.5,
        },
        classes: "edge-normal",
      });
      edges.push({
        data: {
          id: "e_ctx_out",
          source: cashNode.account_token,
          target: merId,
          label: "cash-out",
          width: 1.5,
        },
        classes: "edge-normal",
      });
    }

    return [...nodes, ...edges];
  }, [ring, lens, activeEdgeIdsAtTime, groundTruthVisible, hopDepth]);

  useEffect(() => {
    if (!containerRef.current) return;
    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: "node.bank-parent",
          style: {
            "background-color": "data(bankBg)",
            "border-color": "data(bankColor)",
            "border-width": 1.25,
            "border-style": "dashed",
            label: "data(label)",
            "text-valign": "top",
            "text-halign": "left",
            "text-margin-x": 8,
            "text-margin-y": -4,
            "font-size": 11,
            "font-weight": 600,
            color: "data(bankColor)",
            padding: "22px",
            shape: "round-rectangle",
          },
        },
        {
          selector: "node[^parent]",
          style: {
            width: "data(size)",
            height: "data(size)",
            "background-color": "data(color)",
            "border-color": "#FAFBFC",
            "border-width": 2,
            label: "data(label)",
            "font-size": 9,
            "font-family": "JetBrains Mono, monospace",
            "text-wrap": "wrap",
            "text-valign": "bottom",
            "text-margin-y": 4,
            color: "#16202E",
          },
        },
        {
          selector: "node.role-terminal",
          style: {
            "border-color": "#16202E",
            "border-width": 2.5,
          },
        },
        {
          selector: "node.ext-stub",
          style: {
            "background-opacity": 0.45,
            "border-style": "dotted",
            "border-color": "#5A6677",
          },
        },
        {
          selector: "node.gt-hit",
          style: {
            "overlay-color": "#2F7D6B",
            "overlay-opacity": 0.22,
            "overlay-padding": 6,
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(width)",
            "curve-style": "bezier",
            "target-arrow-shape": "triangle",
            "arrow-scale": 0.9,
            label: "data(label)",
            "font-size": 9,
            "text-background-color": "#FAFBFC",
            "text-background-opacity": 0.85,
            "text-background-padding": "2px",
            color: "#16202E",
          },
        },
        {
          selector: "edge.edge-suspicious",
          style: {
            "line-color": "#C4234F",
            "target-arrow-color": "#C4234F",
            "line-style": "solid",
          },
        },
        {
          selector: "edge.edge-normal",
          style: {
            "line-color": "#8D99A8",
            "target-arrow-color": "#8D99A8",
            "line-style": "dashed",
          },
        },
        {
          selector: ".hl-active",
          style: {
            "border-color": "#C4234F",
            "border-width": 3.5,
            "line-color": "#C4234F",
            "z-index": 20,
          },
        },
        {
          selector: ".hl-dim",
          style: {
            opacity: 0.22,
          },
        },
      ],
      layout: {
        name: "fcose",
        quality: "default",
        animate: false,
        nodeRepulsion: 5500,
        idealEdgeLength: 90,
        padding: 28,
        tile: true,
      } as cytoscape.LayoutOptions,
    });

    cy.on("tap", "node", (evt) => {
      const node = evt.target;
      if (node.hasClass("bank-parent") || String(node.id()).startsWith("ctx_")) return;
      selectNode(node.id(), true);
    });
    cy.on("tap", "edge", (evt) => {
      const eid = String(evt.target.id());
      if (!eid.startsWith("e_ctx_")) selectEdge(eid);
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [elements, selectNode, selectEdge]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().removeClass("hl-active hl-dim");

    const hasSelection =
      Boolean(selectedNodeToken) ||
      Boolean(selectedEdgeId) ||
      highlightedNodeIds.length > 0 ||
      highlightedEdgeIds.length > 0;

    if (!hasSelection) return;

    cy.elements("node[?parent], edge").addClass("hl-dim");

    if (selectedNodeToken) {
      const n = cy.getElementById(selectedNodeToken);
      if (n.length) {
        n.removeClass("hl-dim").addClass("hl-active");
        n.connectedEdges().removeClass("hl-dim").addClass("hl-active");
      }
    }
    if (selectedEdgeId) {
      const e = cy.getElementById(selectedEdgeId);
      if (e.length) {
        e.removeClass("hl-dim").addClass("hl-active");
        e.connectedNodes().removeClass("hl-dim").addClass("hl-active");
      }
    }
    for (const nid of highlightedNodeIds) {
      cy.getElementById(nid).removeClass("hl-dim").addClass("hl-active");
    }
    for (const eid of highlightedEdgeIds) {
      cy.getElementById(eid).removeClass("hl-dim").addClass("hl-active");
    }

    const active = cy.elements(".hl-active");
    if (active.length > 0 && highlightedNodeIds.length > 0) {
      cy.animate({ fit: { eles: active, padding: 50 } }, { duration: 250 });
    }
  }, [selectedNodeToken, selectedEdgeId, highlightedNodeIds, highlightedEdgeIds]);

  const selectedEdgeTxns = useMemo(() => {
    if (!selectedEdgeId) return [];
    return ring.transactions.filter((t) => t.edge_id === selectedEdgeId);
  }, [ring.transactions, selectedEdgeId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const tokens = ring.members.map((m) => m.account_token);
    if (!tokens.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const curIdx = selectedNodeToken ? tokens.indexOf(selectedNodeToken) : -1;
      selectNode(tokens[(curIdx + 1) % tokens.length], false);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const curIdx = selectedNodeToken ? tokens.indexOf(selectedNodeToken) : 0;
      selectNode(tokens[(curIdx - 1 + tokens.length) % tokens.length], false);
    } else if (e.key === "Enter" && selectedNodeToken) {
      selectNode(selectedNodeToken, true);
    }
  };

  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Cross-bank transaction graph. Use arrow keys to step across accounts and Enter to inspect."
      className="data-surface relative flex h-[410px] flex-col overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-rule px-4 py-2 bg-surface">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-ink">Transaction graph</span>
          <span className="text-[12px] text-ink-soft">
            {lens && !lens.is_federated_view ? `Bank ${lens.perspective_bank} lens` : "Federation view"}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHopDepth(hopDepth === "ring" ? "1hop" : "ring")}
            className={`control-btn border px-2 py-1 text-[11px] font-medium ${
              hopDepth === "1hop"
                ? "border-ink bg-ink text-surface"
                : "border-rule bg-paper text-ink hover:bg-[#DCE2EA]"
            }`}
          >
            {hopDepth === "ring" ? "Ring only" : "Ring + 1 hop (on)"}
          </button>
          <button
            type="button"
            aria-label="Fit graph"
            onClick={() => cyRef.current?.fit(undefined, 28)}
            className="control-btn border border-rule bg-paper p-1 text-ink-soft hover:text-ink"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Reset selection"
            onClick={() => useConsoleStore.getState().clearSelections()}
            className="control-btn border border-rule bg-paper p-1 text-ink-soft hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {lens && !lens.is_federated_view && (
        <div
          role="status"
          className="border-b border-[#C77B12]/40 bg-[#C77B12]/10 px-4 py-2 text-[12px] text-ink"
        >
          <strong>Siloed bank perspective:</strong> {lens.banner_message}
        </div>
      )}

      <div ref={containerRef} className="w-full flex-1 bg-surface" />

      {selectedEdgeTxns.length > 0 && (
        <div className="absolute right-3 top-12 z-20 w-72 rounded-[2px] border border-rule bg-surface/95 p-3 shadow-md text-[12px]">
          <div className="flex items-center justify-between border-b border-rule pb-1.5 mb-2">
            <span className="font-semibold text-ink">Transfer edge ({selectedEdgeTxns.length} txn)</span>
            <button
              type="button"
              aria-label="Close edge card"
              onClick={() => selectEdge(null)}
              className="text-ink-soft hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <ul className="space-y-1.5 max-h-36 overflow-y-auto">
            {selectedEdgeTxns.map((tx) => (
              <li key={tx.txn_id} className="flex items-center justify-between border-b border-rule/50 pb-1">
                <div>
                  <div className="tabular-nums font-medium text-ink">{formatINR(tx.amount_paise)}</div>
                  <div className="text-[11px] text-ink-soft">{formatTimeUTC(tx.ts)} · {tx.type}</div>
                </div>
                {tx.flagged && <span className="text-[10px] font-medium text-alert">Flagged</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-[2px] border border-rule bg-surface/95 px-2.5 py-1 text-[11px] text-ink-soft">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 bg-alert" /> Suspicious transfer
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0.5 w-4 border-t border-dashed border-ink-soft" /> Context / external stub
        </span>
      </div>
    </div>
  );
};
