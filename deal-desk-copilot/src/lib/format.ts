const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export const formatUsd = (n: number) => usd.format(Math.round(n));

export const formatPct = (ratio: number) => `${Math.round(ratio * 100).toLocaleString("en-US")}%`;

export const formatMonths = (m: number | null) =>
  m === null ? "Never" : `${m.toFixed(1)} months`;
