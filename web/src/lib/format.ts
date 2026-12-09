export const BANK_META: Record<string, { name: string; color: string; bg: string }> = {
  A: { name: "SBI", color: "#2F6FB0", bg: "rgba(47, 111, 176, 0.08)" },
  B: { name: "HDFC", color: "#7A5BB5", bg: "rgba(122, 91, 181, 0.08)" },
  C: { name: "ICICI", color: "#1F8A8A", bg: "rgba(31, 138, 138, 0.08)" },
  D: { name: "PNB", color: "#B5833A", bg: "rgba(181, 131, 58, 0.08)" },
  E: { name: "Axis", color: "#6B7F3A", bg: "rgba(107, 127, 58, 0.08)" },
  F: { name: "Kotak", color: "#8A4F6B", bg: "rgba(138, 79, 107, 0.08)" },
};

export function formatINR(paise: number): string {
  const inr = paise / 100;
  if (inr >= 10_000_000) return `₹${(inr / 10_000_000).toFixed(2)}Cr`;
  if (inr >= 100_000) return `₹${(inr / 100_000).toFixed(2)}L`;
  if (inr >= 1_000) return `₹${(inr / 1_000).toFixed(1)}K`;
  return `₹${Math.round(inr).toLocaleString("en-IN")}`;
}

export function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function formatTimeUTC(iso: string): string {
  const d = new Date(iso);
  return d.toISOString().slice(11, 16) + " UTC";
}
