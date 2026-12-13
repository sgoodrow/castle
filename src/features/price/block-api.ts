// The Block API (blockApiRoot): Project 1999's item catalog and the prices players post in /auction.
// /price reads Green's market only.
import { blockApiKey, blockApiRoot } from "../../config";
import { DAYS, MINUTES } from "../../shared/time";

const API = `${blockApiRoot}/v1`;

export interface Trader {
  name: string;
  last_price: number | null;
}

export interface SideStats {
  auctions: number;
  median: number;
  p25: number;
  p75: number;
}

// One item's /auction market on Green: GET /v1/items/{name}/market.
export interface Market {
  name: string;
  price_pp: number | null; // median WTS asking price; null with fewer than 2 sellers in a year
  price_window: "30d" | "90d" | "1yr" | null;
  price_listings: number | null;
  wts: SideStats | null; // last 12 months; null without a priced post
  wtb: SideStats | null;
  active: { sellers: Trader[]; buyers: Trader[] }; // who posted in the last 7 days
  auctions: { timestamp: string; side: "wts" | "wtb"; price: number }[];
}

class NotFound extends Error {}

const get = async <T>(path: string): Promise<T> => {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${blockApiKey}` },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 404) throw new NotFound();
  if (!res.ok)
    throw new Error(`The Block API answered ${res.status} to ${path}`);
  return (await res.json()) as T;
};

// The item's Green market, or undefined when the catalog has no item by that name.
export const greenMarket = async (name: string) => {
  try {
    return await get<Market>(
      `/items/${encodeURIComponent(name)}/market?server=green`
    );
  } catch (e) {
    if (e instanceof NotFound) return undefined;
    console.error(`/price couldn't get a market: ${e}`);
    throw new Error(
      "The prices can't be reached right now. Try again in a minute."
    );
  }
};

// Every item name in the catalog, for autocomplete. The catalog changes only when the API syncs its
// data, so the names are fetched at most once a day; after a failed fetch, again in a minute.
let names: string[] = [];
let nextLoad = 0;
let loading: Promise<void> | undefined;

const loadNames = async () => {
  try {
    const { items } = await get<{ items: { name: string }[] }>("/items");
    names = items.map((i) => i.name);
    nextLoad = Date.now() + DAYS;
  } catch (e) {
    console.error(`couldn't load the item names for /price: ${e}`);
    nextLoad = Date.now() + MINUTES;
  }
};

export const itemNames = async () => {
  if (Date.now() >= nextLoad) {
    loading ??= loadNames().finally(() => (loading = undefined));
  }
  await loading;
  return names;
};
