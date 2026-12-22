const number = (value: number, digits: number) =>
  value.toLocaleString("en-US", { maximumFractionDigits: digits });

/** Keep the first few digits only: these are estimates, not counts. */
export function roundTo(value: number, significant: number): number {
  if (value === 0 || !Number.isFinite(value)) return 0;
  const factor = 10 ** (significant - Math.ceil(Math.log10(Math.abs(value))));
  return Math.round(value * factor) / factor;
}

export function formatCount(value: number): string {
  const v = roundTo(value, 3);
  if (v >= 1e9) return `${number(v / 1e9, 2)} billion`;
  if (v >= 1e6) return `${number(v / 1e6, 2)} million`;
  if (v >= 1000) return number(v, 0);
  if (v >= 10) return number(roundTo(value, 2), 0);
  return number(value, value < 1 ? 2 : 1);
}

export function formatHa(value: number): string {
  if (value >= 100) return formatCount(value);
  return number(value, value < 10 ? 2 : 1);
}

export function formatShare(share: number): string {
  const percent = share * 100;
  if (percent > 0 && percent < 1) return "under 1%";
  if (percent > 99 && percent < 100) return "over 99%";
  return `${Math.round(percent)}%`;
}
