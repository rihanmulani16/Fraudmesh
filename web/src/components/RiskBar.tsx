import React from "react";

interface RiskBarProps {
  value: number; // 0-100
  threshold?: number;
  compact?: boolean;
}

export const RiskBar: React.FC<RiskBarProps> = ({ value, threshold = 75, compact = false }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const fillColor = clamped >= 75 ? "var(--alert)" : clamped >= 50 ? "var(--caution)" : "var(--safe)";

  return (
    <div className="flex items-center gap-2" aria-label={`Risk score ${clamped} out of 100`}>
      <div
        className="relative overflow-hidden rounded-[2px] bg-[#DCE2EA]"
        style={{ width: compact ? 84 : 120, height: compact ? 6 : 8 }}
      >
        <div
          style={{
            width: `${clamped}%`,
            height: "100%",
            backgroundColor: fillColor,
            transition: "width 200ms ease",
          }}
        />
        <div
          title={`Threshold ${threshold}`}
          style={{
            position: "absolute",
            left: `${threshold}%`,
            top: 0,
            bottom: 0,
            width: 1.5,
            backgroundColor: "var(--ink)",
            opacity: 0.65,
          }}
        />
      </div>
      <span className="tabular-nums text-[13px] font-semibold" style={{ color: fillColor }}>
        {clamped}
      </span>
    </div>
  );
};
