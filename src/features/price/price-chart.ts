// A year of an item's WTS asks in /auction as a small PNG for a Discord embed: a rolling 28-day median
// with the middle half of asks as a band around it. Medians, since a post's price is as written,
// sometimes for a whole stack. Drawn small and scaled up, so it reads at Discord's preview size.
import { Resvg } from "@resvg/resvg-js";
import { DAYS } from "../../shared/time";
import type { Market } from "./block-api";

const W = 320;
const H = 128;
const M = { l: 34, r: 60, t: 8, b: 20 }; // r fits the widest price label, "8.88m", at 46px
// On Discord's dark embed.
const C = {
  bg: "#2b2d31",
  grid: "#3f4147",
  text: "#dbdee1",
  muted: "#949ba4",
  wts: "#3987e5",
};

// Platinum in at most three digits and a unit, as players write it: 450, 3.75k, 23.8k, 124k, 1.25m.
export const pp = (n: number) => {
  const short = (x: number) => String(+x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0));
  if (n >= 999_500) return `${short(n / 1e6)}m`;
  if (n >= 1000) return `${short(n / 1000)}k`;
  return String(n);
};

const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};

const niceStep = (raw: number) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
};

interface Point {
  t: number;
  p: number;
}
type Window = { t: number; p25: number; med: number; p75: number };

// The median and quartiles of the 28 days up to every third day, split into runs where the window
// held at least 3 posts, so a thin stretch leaves a gap rather than a line through one post.
const rolling = (posts: Point[], start: number, end: number) => {
  const runs: Window[][] = [[]];
  for (let t = start + 14 * DAYS; t <= end; t += 3 * DAYS) {
    const ps = posts
      .filter((q) => q.t > t - 28 * DAYS && q.t <= t)
      .map((q) => q.p);
    if (ps.length >= 3) {
      runs[runs.length - 1].push({
        t,
        p25: quantile(ps, 0.25),
        med: quantile(ps, 0.5),
        p75: quantile(ps, 0.75),
      });
    } else if (runs[runs.length - 1].length) {
      runs.push([]);
    }
  }
  return runs.filter((r) => r.length > 1);
};

// Undefined when there are no WTS posts in the last year to chart.
export const priceChart = (market: Market, now: number) => {
  const start = now - 365 * DAYS;
  const posts = market.auctions
    .map((a) => ({ side: a.side, t: Date.parse(a.timestamp), p: a.price }))
    .filter((a) => a.side === "wts" && a.t >= start);
  if (!posts.length) return;
  const prices = posts.map((q) => q.p);

  // The scale leaves out the top and bottom 3% of asks, which are mostly stack prices and typos.
  let lo = quantile(prices, 0.03);
  let hi = quantile(prices, 0.97);
  const pad = (hi - lo) * 0.15 || hi * 0.1 || 1;
  lo = Math.max(0, lo - pad);
  hi += pad;

  const x = (t: number) =>
    (M.l + ((t - start) / (now - start)) * (W - M.l - M.r)).toFixed(1);
  const y = (p: number) => M.t + (1 - (p - lo) / (hi - lo)) * (H - M.t - M.b);
  const out: string[] = [
    `<rect width="${W}" height="${H}" rx="4" fill="${C.bg}"/>`,
  ];

  const step = niceStep((hi - lo) / 2.5);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    out.push(
      `<line x1="${M.l}" x2="${W - M.r}" y1="${y(v)}" y2="${y(v)}" stroke="${C.grid}"/>`,
      `<text x="${M.l - 4}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="${C.muted}">${pp(v)}</text>`
    );
  }
  // Every third month's first day.
  const month = new Date(start);
  month.setUTCDate(1);
  for (let i = 0; ; i++) {
    month.setUTCMonth(month.getUTCMonth() + 1);
    if (month.getTime() >= now) break;
    if (i % 3) continue;
    const name = month.toLocaleString("en", {
      month: "short",
      timeZone: "UTC",
    });
    out.push(
      `<text x="${x(month.getTime())}" y="${H - 5}" text-anchor="middle" font-size="11" fill="${C.muted}">${name}</text>`
    );
  }

  out.push(
    `<clipPath id="plot"><rect x="${M.l}" y="${M.t}" width="${W - M.l - M.r}" height="${H - M.t - M.b}"/></clipPath>`,
    `<g clip-path="url(#plot)">`
  );
  for (const run of rolling(posts, start, now)) {
    const top = run.map((w) => `${x(w.t)},${y(w.p75).toFixed(1)}`);
    const bottom = run.map((w) => `${x(w.t)},${y(w.p25).toFixed(1)}`).reverse();
    const median = run.map((w) => `${x(w.t)},${y(w.med).toFixed(1)}`).join(" ");
    out.push(
      `<polygon points="${[...top, ...bottom].join(" ")}" fill="${C.wts}" fill-opacity="0.22"/>`,
      `<polyline points="${median}" fill="none" stroke="${C.wts}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
    );
  }
  out.push(`</g>`);

  // Today's asking price beside the line's end, kept off the image's top and bottom so it's never cut off.
  if (market.price_pp !== null) {
    const at = Math.min(H - 10, Math.max(10, y(market.price_pp)));
    out.push(
      `<text x="${W - M.r + 6}" y="${at + 4.5}" font-size="13" font-weight="bold" fill="${C.text}">${pp(market.price_pp)}</text>`
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="DejaVu Sans, sans-serif">${out.join("")}</svg>`;
  return new Resvg(svg, {
    fitTo: { mode: "zoom", value: 2 },
    // The slim Docker image has no fontconfig for resvg to find its fonts by, so their folder is named.
    font: {
      loadSystemFonts: true,
      fontDirs: ["/usr/share/fonts"],
      defaultFontFamily: "DejaVu Sans",
    },
  })
    .render()
    .asPng();
};
