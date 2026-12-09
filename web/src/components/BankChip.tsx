import React from "react";
import { BANK_META } from "../lib/format";

export const BankChip: React.FC<{ bank: string; showName?: boolean }> = ({ bank, showName = true }) => {
  const meta = BANK_META[bank] ?? { name: bank, color: "#5A6677", bg: "rgba(90,102,119,0.08)" };
  return (
    <span
      className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[12px] font-medium control-btn border"
      style={{
        borderColor: meta.color,
        backgroundColor: meta.bg,
        color: meta.color,
      }}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
      <span>
        {bank}
        {showName ? ` · ${meta.name}` : ""}
      </span>
    </span>
  );
};
