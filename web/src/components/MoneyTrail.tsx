import React, { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { Play, Pause } from "lucide-react";
import type { components } from "../types/api.generated";
import { BANK_META, formatINR, formatTimeUTC } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";

type Ring = components["schemas"]["Ring"];

export const MoneyTrail: React.FC<{ ring: Ring }> = ({ ring }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(1);
  const { selectedEdgeId, selectedNodeToken, selectEdge, selectNode } = useConsoleStore();

  const banks = useMemo(() => [...ring.banks].sort() as string[], [ring.banks]);

  useEffect(() => {
    if (!playing) return;
    setPlayProgress(0);
    const start = performance.now();
    const duration = 2600;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setPlayProgress(p);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setPlaying(false);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = 1120;
    const laneH = 56;
    const pad = { top: 26, right: 44, bottom: 32, left: 108 };
    const height = pad.top + pad.bottom + Math.max(2, banks.length) * laneH;

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${width} ${height}`);

    const tStart = new Date(ring.window.start).getTime();
    const tEnd = Math.max(tStart + 60_000, new Date(ring.window.end).getTime());
    const xScale = d3.scaleLinear().domain([tStart, tEnd]).range([pad.left, width - pad.right]);

    const bankY = (b: string) => {
      const idx = Math.max(0, banks.indexOf(b));
      return pad.top + idx * laneH + laneH / 2;
    };

    // Bank swimlanes
    banks.forEach((b, idx) => {
      const meta = BANK_META[b] ?? { name: b, color: "#5A6677", bg: "rgba(90,102,119,0.06)" };
      svg
        .append("rect")
        .attr("x", pad.left)
        .attr("y", pad.top + idx * laneH + 3)
        .attr("width", width - pad.left - pad.right)
        .attr("height", laneH - 6)
        .attr("rx", 2)
        .attr("fill", meta.bg)
        .attr("stroke", "#DCE2EA")
        .attr("stroke-width", 1);

      svg
        .append("text")
        .attr("x", 12)
        .attr("y", bankY(b) + 4)
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .attr("fill", meta.color)
        .text(`Bank ${b} · ${meta.name}`);
    });

    // Time ticks
    const ticks = xScale.ticks(5);
    ticks.forEach((tv) => {
      const x = xScale(tv);
      svg
        .append("line")
        .attr("x1", x)
        .attr("x2", x)
        .attr("y1", pad.top)
        .attr("y2", height - pad.bottom)
        .attr("stroke", "#CDD4DE")
        .attr("stroke-dasharray", "2,3");

      svg
        .append("text")
        .attr("x", x)
        .attr("y", height - 10)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .attr("fill", "#5A6677")
        .attr("class", "tabular-nums")
        .text(new Date(tv).toISOString().slice(11, 16));
    });

    const memberMap = new Map(ring.members.map((m) => [m.account_token, m]));
    const maxAmt = Math.max(1, ...ring.transactions.map((t) => t.amount_paise));
    const currentCutTs = tStart + (tEnd - tStart) * playProgress;

    // Transfer ribbons
    ring.transactions.forEach((tx) => {
      const u = memberMap.get(tx.from);
      const v = memberMap.get(tx.to);
      if (!u || !v) return;
      const txTs = new Date(tx.ts).getTime();
      if (playing && txTs > currentCutTs) return;

      const x1 = xScale(new Date(u.first_seen).getTime());
      const x2 = xScale(txTs);
      const y1 = bankY(u.bank);
      const y2 = bankY(v.bank);
      const cx = (x1 + x2) / 2;
      const strokeW = 2 + (tx.amount_paise / maxAmt) * 6;
      const isSelected = selectedEdgeId === tx.edge_id || selectedNodeToken === u.account_token || selectedNodeToken === v.account_token;
      const hasAnySelection = Boolean(selectedEdgeId || selectedNodeToken);

      svg
        .append("path")
        .attr("d", `M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`)
        .attr("fill", "none")
        .attr("stroke", tx.flagged ? "#C4234F" : "#8D99A8")
        .attr("stroke-width", strokeW)
        .attr("stroke-opacity", hasAnySelection ? (isSelected ? 0.95 : 0.18) : tx.flagged ? 0.8 : 0.45)
        .style("cursor", "pointer")
        .on("click", () => selectEdge(tx.edge_id))
        .append("title")
        .text(`${tx.from} -> ${tx.to}: ${formatINR(tx.amount_paise)} at ${formatTimeUTC(tx.ts)}`);
    });

    // Account dots + dwell-time horizontal tails
    ring.members.forEach((m) => {
      const meta = BANK_META[m.bank] ?? { color: "#16202E" };
      const t0 = new Date(m.first_seen).getTime();
      const x = xScale(t0);
      const xDwell = Math.min(width - pad.right, xScale(t0 + m.median_dwell_sec * 1000));
      const y = bankY(m.bank);
      const isSel = selectedNodeToken === m.account_token;

      // Dwell tail
      svg
        .append("line")
        .attr("x1", x)
        .attr("x2", Math.max(x + 8, xDwell))
        .attr("y1", y)
        .attr("y2", y)
        .attr("stroke", meta.color)
        .attr("stroke-width", 3)
        .attr("stroke-linecap", "round")
        .attr("opacity", 0.55);

      svg
        .append("circle")
        .attr("cx", x)
        .attr("cy", y)
        .attr("r", isSel ? 8 : 6)
        .attr("fill", m.risk >= 0.8 ? "#C4234F" : meta.color)
        .attr("stroke", "#FAFBFC")
        .attr("stroke-width", 2)
        .style("cursor", "pointer")
        .on("click", () => selectNode(m.account_token, true))
        .append("title")
        .text(`${m.account_token} (${m.role}) · dwell ${m.median_dwell_sec}s · risk ${Math.round(m.risk * 100)}`);
    });
  }, [ring, banks, selectedEdgeId, selectedNodeToken, playing, playProgress, selectEdge, selectNode]);

  return (
    <section className="data-surface overflow-hidden" aria-label="Money Trail chronological swimlane">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule px-4 py-2.5">
        <div>
          <h2 className="text-[14px] font-semibold text-ink">Money Trail</h2>
          <p className="text-[12px] text-ink-soft">
            Each horizontal tail shows how quickly funds left an account; short tails across banks mark rapid pass-through layering.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="control-btn inline-flex items-center gap-1.5 border border-rule bg-paper px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-[#DCE2EA]"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{playing ? "Pause trail" : "Animate flow"}</span>
        </button>
      </div>
      <div className="p-3 overflow-x-auto">
        <svg ref={svgRef} className="w-full min-w-[720px]" role="img" aria-label="Money Trail diagram" />
      </div>
    </section>
  );
};
