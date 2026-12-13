// /price: what an item sells for on Green, from the prices players post in /auction, with a year of
// them charted. Raiders only.
import {
  AttachmentBuilder,
  AutocompleteInteraction,
  CacheType,
  ChatInputCommandInteraction,
  EmbedBuilder,
  GuildMemberRoleManager,
} from "discord.js";
import { raiderRoleId } from "../../config";
import { SimpleCommand } from "../../shared/command/simple-command";
import { greenMarket, itemNames, type Market, type Trader } from "./block-api";
import { pp, priceChart } from "./price-chart";

const ITEM = "item";
const CHART = "price-chart.png";
const SHOWN_TRADERS = 5;
const LISTED_TRADERS = 10; // the API lists at most this many on each side

const WINDOW: Record<NonNullable<Market["price_window"]>, string> = {
  "30d": "last 30 days",
  "90d": "last 90 days",
  "1yr": "last year",
};

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const range = (lo: number, hi: number) =>
  pp(lo) === pp(hi) ? pp(lo) : `${pp(lo)}–${pp(hi)}`;

const traders = (side: string, ts: Trader[]) => {
  const shown = ts
    .slice(0, SHOWN_TRADERS)
    .map((t) =>
      t.last_price === null ? t.name : `${t.name} ${pp(t.last_price)}`
    );
  const more =
    ts.length >= LISTED_TRADERS
      ? " and others"
      : ts.length > SHOWN_TRADERS
        ? ` +${ts.length - SHOWN_TRADERS} more`
        : "";
  return `${side}: ${shown.join(", ")}${more}`;
};

const describeMarket = (m: Market) => {
  const lines: string[] = [];
  if (
    m.price_pp !== null &&
    m.price_window !== null &&
    m.price_listings !== null
  ) {
    lines.push(
      `**WTS ${pp(m.price_pp)}** · median of ${count(m.price_listings, "seller")}, ${WINDOW[m.price_window]}`
    );
  } else if (m.wts) {
    lines.push("**WTS** · too few sellers to price");
  }
  if (m.wtb) {
    lines.push(
      `**WTB ${pp(m.wtb.median)}** · median of ${count(m.wtb.auctions, "post")}, last year`
    );
  }
  if (m.wts) {
    lines.push(
      `Half of this year's ${count(m.wts.auctions, "WTS post")} asked ${range(m.wts.p25, m.wts.p75)}`
    );
  }
  if (!lines.length) {
    lines.push("No one has posted a price for it in the last year.");
  }
  const { sellers, buyers } = m.active;
  if (sellers.length || buyers.length) {
    lines.push("", "**Last 7 days**");
    if (sellers.length) lines.push(traders("Selling", sellers));
    if (buyers.length) lines.push(traders("Buying", buyers));
  }
  return lines.join("\n");
};

class PriceCommand extends SimpleCommand {
  public get command() {
    return super.command.addStringOption((o) =>
      o
        .setName(ITEM)
        .setDescription("The item's name")
        .setRequired(true)
        .setAutocomplete(true)
    );
  }

  // Names that start with what's typed come first, then names that contain it.
  public async getOptionAutocomplete(
    option: string,
    interaction: AutocompleteInteraction<CacheType>
  ) {
    if (option !== ITEM) return [];
    const typed = String(interaction.options.getFocused()).toLowerCase();
    const starts: string[] = [];
    const contains: string[] = [];
    for (const name of await itemNames()) {
      const at = name.toLowerCase().indexOf(typed);
      if (at === 0) starts.push(name);
      else if (at > 0) contains.push(name);
    }
    return [...starts, ...contains]
      .slice(0, 25)
      .map((name) => ({ name, value: name }));
  }

  public async execute(interaction: ChatInputCommandInteraction<CacheType>) {
    const roles = interaction.member?.roles as GuildMemberRoleManager;
    if (!roles.cache.has(raiderRoleId)) {
      throw new Error("Must be a raider to use this command");
    }
    const item = interaction.options.getString(ITEM, true);
    const market = await greenMarket(item);
    // Not what was typed: the answer is public, and it could @mention.
    if (!market) {
      throw new Error(
        "No item has that name. Pick one from the list as you type it."
      );
    }
    const embed = new EmbedBuilder()
      .setTitle(market.name)
      .setDescription(describeMarket(market))
      .setFooter({ text: "Green · platinum asked in /auction" });
    const chart = priceChart(market, Date.now());
    if (chart) embed.setImage(`attachment://${CHART}`);
    await interaction.editReply({
      embeds: [embed],
      files: chart ? [new AttachmentBuilder(chart, { name: CHART })] : [],
    });
  }
}

export const priceCommand = new PriceCommand(
  "price",
  "What an item sells for on Green, from /auction",
  false
);
