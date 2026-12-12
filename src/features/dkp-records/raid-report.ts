import {
  Message,
  EmbedBuilder,
  embedLength,
  TextBasedChannel,
  ThreadChannel,
} from "discord.js";
import {
  capitalize,
  chunk,
  compact,
  every,
  flatMap,
  max,
  sum,
  uniq,
} from "lodash";
import { raiderRoleId } from "../../config";
import { redisChannels, redisClient } from "../../redis/client";
import { CreateRaidResponse, RaidEventData } from "../../services/castledkp";
import { DAYS, SECONDS } from "../../shared/time";
import { code, isEqDkpPlusEnabled } from "../../shared/util";
import { AdjustmentData, EVERYONE, RaidTick, RaidTickData } from "./raid-tick";
import {
  odkpCharacterCache,
  openDkpService,
} from "../../services/openDkpService";
import { RaidValue } from "../../services/raidValuesService";
import type { ODKPAdjustment } from "../../services/openDkpService";
import { PilotCredit } from "./create/pilot-checks";

export interface LootData {
  item: string;
  buyer: string;
  price: number;
  tickNumber: number;
}

interface RaidData {
  filename: string;
  ticks: RaidTickData[];
  // the OpenDKP raid the report was uploaded as
  raidId?: number;
}

const RAID_REPORT_TITLE = "Raid Report";
const INSTRUCTIONS_TITLE = "Instructions";
const CLASS_SUMMARY_TITLE = "Class Summary";
const THREAD_EMBED_CHAR_LIMIT = 4000;
// Discord caps all the embeds in one message at 6000 characters together; keep a little spare
const MESSAGE_EMBEDS_CHAR_LIMIT = 5900;
const SECOND_COLUMN_LENGTH = 6;
// a botpilot's replaced bots after the first wrap onto lines of their own, this many to a line
const BOTS_PER_LINE = 2;

const isRaidReportMessage = (m: Message) =>
  !!m.embeds.find((e) => e.title === RAID_REPORT_TITLE);

const isNotEmpty = (m: Message) => !!m.embeds.find((e) => e.length === 0);

const INSTRUCTIONS_HEADING = `**${INSTRUCTIONS_TITLE}**`;

// threads posted before the instructions were their own message keep them in an embed below the
// report, which is edited along with it
const isInstructionsEmbedMessage = (m: Message) =>
  !!m.embeds.find((e) => e.title === INSTRUCTIONS_TITLE);

/** The message deputies ✅ to upload the raid. */
export const isRaidInstructionsMessage = (m: Message) =>
  isInstructionsEmbedMessage(m) ||
  (m.author.id === m.client.user.id &&
    m.content.startsWith(INSTRUCTIONS_HEADING));

const isClassSummaryMessage = (m: Message) =>
  !!m.embeds.find((e) => e.title === CLASS_SUMMARY_TITLE);

const instructionsIntro = () => `• <@&${raiderRoleId}>s may use the \`!commands\` to submit change requests.
• The bot will react with ⚠️ if the request is invalid (wrong format).
• Deputies will ✅ requests to add them the raid report.
• Deputies will ✅ this message to upload the raid.
• Requests made by deputies are automatically added to the raid report.

Kill bonus values: <https://docs.google.com/spreadsheets/d/1cZdD1HOtDutOvxkEp0-upfx5qyY4C-pfaME7VM7ou40/edit?gid=131422595#gid=131422595>`;

const INSTRUCTIONS_COMMANDS = [
  {
    name: "Add a name to raid ticks. Tick numbers and context are optional.",
    value: "`!add Matil 2, 3 (context)`",
  },
  {
    name: "Remove a name from raid ticks. Tick numbers and context are optional.",
    value: "`!rem Matil 2, 3 (context)`",
  },
  {
    name: "Replace a name on raid ticks. Tick numbers and context are optional.",
    value: "`!rep Ratburgh with Matil 2, 3 (context)`",
  },
  {
    name: "Add an adjustment to the first raid tick. Context is optional.",
    value: "`!adj Matil 5 reason (context)`",
  },
  {
    name: "Deputies: Assign raid tick event types and values.",
    value: '`/raid tick event: "Cazic Thule" tick: "1" value: "3"`',
  },
];

const paginate = (lines: string[]): string[] => {
  const pages: string[] = [""];
  lines.forEach((line) => {
    if (pages[pages.length - 1].length + line.length > THREAD_EMBED_CHAR_LIMIT) {
      pages.push("");
    }
    pages[pages.length - 1] += `\n${line}`;
  });
  return pages;
};

/**
 * The report's embeds for one message holding up to `limit` characters of embeds, starting at
 * line `from`, and the line after the last one they hold. A message's lines are split into at
 * most two embeds, since one holds up to 4000 and a message up to 6000.
 */
const fillMessage = (
  lines: string[],
  from: number,
  limit: number
): [EmbedBuilder[], number] => {
  const capacity = limit - 2 * embedLength(reportEmbed("").toJSON());
  let next = from;
  let length = 0;
  while (next < lines.length && length + lines[next].length + 1 <= capacity) {
    length += lines[next].length + 1;
    next++;
  }
  const taken = lines.slice(from, next);
  return [taken.length > 0 ? paginate(taken).map(reportEmbed) : [], next];
};

const reportEmbed = (page: string) =>
  new EmbedBuilder({
    title: RAID_REPORT_TITLE,
    description: `${code}diff
${page}${code}`,
  });

export const getRaidReportMessages = async (channel: TextBasedChannel) => {
  if (!channel.isThread()) {
    throw new Error(
      "Could not find raid report messages because channel is not a thread."
    );
  }

  const starter = await channel.fetchStarterMessage();
  if (!starter) {
    throw new Error(
      "Could not find raid report messages because the thread starter message could not be found"
    );
  }
  const all = await channel.messages.fetch({
    after: starter.id,
    // a "very large" raid (e.g. 9 ticks on a quake) is posted as 2 or 3 report messages, then the
    // class summary and the instructions; 10 leaves room in case something crazy happens
    limit: 10,
  });
  const messages = [
    ...all
      .reverse()
      .filter(
        (m) =>
          isRaidReportMessage(m) ||
          isInstructionsEmbedMessage(m) ||
          isClassSummaryMessage(m) ||
          isNotEmpty(m)
      )
      .values(),
  ];
  if (messages.length === 0) {
    throw new Error("Could not find raid report messages.");
  }
  return messages;
};

const reportLocks = new Map<string, Promise<unknown>>();

/**
 * Runs read-modify-write edits of one thread's report one at a time. Without this, two
 * approvals that land together each save their own copy and one silently undoes the other.
 */
export const withRaidReportLock = async <T>(
  threadId: string,
  edit: () => Promise<T>
): Promise<T> => {
  const run = (reportLocks.get(threadId) ?? Promise.resolve())
    .catch(() => undefined)
    .then(edit);
  const tail = run.catch(() => undefined);
  reportLocks.set(threadId, tail);
  try {
    return await run;
  } finally {
    if (reportLocks.get(threadId) === tail) {
      reportLocks.delete(threadId);
    }
  }
};

/**
 * The saved report alone, with no Discord or OpenDKP calls. Edits use this inside
 * withRaidReportLock, which runs one at a time, so a slow call here delays every queued ✅.
 */
export const loadRaidReport = async (threadId: string) => {
  const report = await findRaidReport(threadId);
  if (!report) {
    throw new Error("Could not find raid report in database.");
  }
  return report;
};

/** The saved report, if it hasn't expired. */
export const findRaidReport = async (
  threadId: string
): Promise<RaidReport | undefined> => {
  const serialized = await redisClient.get(threadId);
  return serialized ? new RaidReport(JSON.parse(serialized)) : undefined;
};

/** The saved report plus its messages, for callers that render it themselves. */
export const getRaidReport = async (channel: TextBasedChannel) => {
  const messages = await getRaidReportMessages(channel);

  // refill the character cache (used for class summaries) if it has expired
  await openDkpService.getCharacters().catch(() => undefined);

  return { report: await loadRaidReport(channel.id), messages };
};

export class RaidReport {
  private readonly firstColumnLength: number;
  private readonly filename: string;
  private readonly ticks: RaidTick[];
  private raidId?: number;

  public constructor(data: RaidData) {
    this.filename = data.filename;
    this.ticks = data.ticks.map((t) => new RaidTick(t));
    this.raidId = data.raidId;

    this.firstColumnLength =
      max(
        [...this.allAttendees, ...this.allAdjustees, EVERYONE].map(
          (a) => a.length
        )
      ) || 0;
  }

  public get allTicksHaveEvent(): boolean {
    return every(this.allTickNumbers.map((i) => this.getRaidTick(i).hasEvent));
  }

  public get netDkp(): number {
    return this.ticks.reduce((s, t) => s + (t.earned - t.spent), 0);
  }

  public async tryUpdateThreadName(channel: ThreadChannel) {
    const name = this.getThreadName();
    if (channel.name === name) {
      return;
    }
    await channel.setName(name);
  }

  public get finished(): boolean {
    return every(this.ticks, (t) => t.data.finished);
  }

  public getThreadName(): string {
    const emoji = this.finished ? "✅" : this.allTicksHaveEvent ? "❕" : "❔";
    const label = every(this.ticks, (t) => t.hasEvent)
      ? uniq(this.ticks.map(({ eventAbreviation }) => eventAbreviation)).join(
        ", "
      )
      : `${this.filename.replace(/[^a-zA-Z]+/g, "")}?`;
    return `${emoji} ${this.ticks[0].shortDate} (${Math.round(this.netDkp)}) ${label || "Unidentified"
      }`;
  }

  public getCreditCommands(): string[] {
    return flatMap(this.ticks, (t) => t.creditCommands);
  }

  public get pilotCredits(): PilotCredit[] {
    return flatMap(this.ticks, (t) => t.data.credits).flatMap((c) =>
      c.type === "PILOT" ? [{ bot: c.character, pilot: c.pilot }] : []
    );
  }

  public async updateMessages(messages: Message[]) {
    // what each message holds besides the report: the class summary, or an older thread's instructions
    const fixed = messages.map((m) => [
      ...(isInstructionsEmbedMessage(m) ? [this.instructionsEmbed] : []),
      ...(isClassSummaryMessage(m) ? [this.classSummaryEmbed] : []),
    ]);
    const raidReportEmbeds = this.getRaidReportMessageEmbeds(
      fixed.map((embeds) => sum(embeds.map((e) => embedLength(e.toJSON()))))
    );

    try {
      await Promise.all(
        messages.map((m, i) => {
          const embeds = [...raidReportEmbeds[i], ...fixed[i]];
          // a report message the report no longer reaches, e.g. a spare one; Discord won't keep it empty
          return embeds.length > 0 ? m.edit({ embeds }) : m.delete();
        })
      );
    } catch (err) {
      throw new Error(
        `Could not generate edited raid report with action values: ${err}`
      );
    }
  }

  private get data(): RaidData {
    return {
      filename: this.filename,
      ticks: this.ticks.map((t) => t.data),
      raidId: this.raidId,
    };
  }

  /** The OpenDKP raid the report was uploaded as, if it has been. */
  public get uploadedRaidId(): number | undefined {
    return this.raidId;
  }

  public markUploaded(raidId: number) {
    this.ticks.forEach((t) => (t.data.finished = true));
    this.raidId = raidId;
  }

  /** Whether each tick, in order, has the player. */
  public attendanceOf(name: string): boolean[] {
    return this.ticks.map((t) => t.hasPlayer(name));
  }

  public async save(threadId: string) {
    const serialized = JSON.stringify(this.data);
    const channel = redisChannels.raidReportChange(threadId);
    // kept 90 days from its last edit, uploaded or not, since edits can come after upload; Redis counts seconds
    await redisClient.set(threadId, serialized, {
      EX: (90 * DAYS) / SECONDS,
    });
    await redisClient.publish(channel, serialized);
  }

  /** The instructions as their own message, posted after the report; it never changes. */
  public get instructions(): string {
    return `${INSTRUCTIONS_HEADING}
${instructionsIntro()}

${INSTRUCTIONS_COMMANDS.map(({ name, value }) => `**${name}**\n${value}`).join(
  "\n"
)}`;
  }

  /** For threads that still keep the instructions in an embed below the report. */
  public get instructionsEmbed(): EmbedBuilder {
    return new EmbedBuilder({
      title: INSTRUCTIONS_TITLE,
      description: instructionsIntro(),
    }).addFields(INSTRUCTIONS_COMMANDS);
  }

  public getReceiptEmbeds(
    created: CreateRaidResponse[],
    failed: string[]
  ): EmbedBuilder[] {
    const embeds = created.map(
      ({ eventUrlSlug, id, invalidNames, tick }) =>
        tick.getCreatedEmbed?.(eventUrlSlug, id, invalidNames) ||
        new EmbedBuilder({})
    );
    if (failed.length > 0) {
      embeds.push(
        new EmbedBuilder({
          title: `${failed.length} problem${failed.length > 1 ? "s" : ""
            } with the upload.`,
          description: failed.join("\n"),
        })
      );
    }
    return embeds;
  }

  /** Posted below the raid report, so the ticks themselves stay compact. */
  public get classSummaryEmbed(): EmbedBuilder {
    return new EmbedBuilder({ title: CLASS_SUMMARY_TITLE }).addFields(
      this.ticks.map((t) => ({
        name: `${t.name} · ${t.data.attendees.length} attending`,
        value: `${code}
${t.renderClasses((name) => this.getClass(name))}${code}`,
      }))
    );
  }

  /** The report's embeds for each message it is first posted as, before the class summary. */
  public getPostedEmbeds(): EmbedBuilder[][] {
    const lines = this.reportLines;
    const posted: EmbedBuilder[][] = [];
    for (let next = 0; next < lines.length; ) {
      const [embeds, after] = fillMessage(lines, next, MESSAGE_EMBEDS_CHAR_LIMIT);
      if (after === next) {
        throw new Error(`A raid report line is too long to post: ${lines[next]}`);
      }
      posted.push(embeds);
      next = after;
    }
    return posted;
  }

  /**
   * The report's embeds for each of the thread's messages, given how many characters each one's
   * other embeds already use (the class summary, or an older thread's instructions). The thread
   * can't gain messages above the credit !commands, so the report fills them in order, each up to
   * Discord's limit, and a short report stays in the first.
   */
  public getRaidReportMessageEmbeds(reserved: number[]): EmbedBuilder[][] {
    const lines = this.reportLines;
    let next = 0;
    const embeds = reserved.map((r) => {
      const [taken, after] = fillMessage(
        lines,
        next,
        MESSAGE_EMBEDS_CHAR_LIMIT - r
      );
      next = after;
      return taken;
    });
    if (next < lines.length) {
      throw new Error(
        `The raid report is too long for its ${reserved.length} messages`
      );
    }
    return embeds;
  }

  private get reportLines(): string[] {
    return `${this.ticks
      .map((t) => t.renderTick(this.firstColumnLength, SECOND_COLUMN_LENGTH))
      .join("\n\n")}

${this.attendance}`.split("\n");
  }

  public async uploadRemainingRaidTicks(threadUrl: string) {
    const failed: string[] = [];
    const created: CreateRaidResponse[] = [];

    try {
      const { errors, response } = await openDkpService.createRaidFromTicks(
        this.ticks,
        threadUrl
      );
      created.push({
        eventUrlSlug: `http://castle.opendkp.com/#/raids/${response.RaidId}`,
        id: response.RaidId || -1,
        tick: response,
        invalidNames: [],
      });
      this.ticks.forEach((t) => (t.data.finished = true));
      this.raidId = response.RaidId;
      failed.push(...errors);
    } catch (err: unknown) {
      failed.push((err as Error).toString());
      throw err;
    }

    if (isEqDkpPlusEnabled()) {
      const settled = await Promise.allSettled(
        this.ticks
          .filter((t) => !t.data.finished)
          .map((t) => t.uploadAsRaid(threadUrl))
      );

      settled.forEach((s) => {
        if (s.status === "fulfilled") {
          created.push(s.value);
        } else {
          failed.push(s.reason);
        }
      });
    }

    return { created, failed };
  }

  public addAdjustment(adjustment: AdjustmentData) {
    this.getRaidTick(1).addAdjustment(adjustment);
  }

  /** The adjustment as the upload sends it to OpenDKP, from tick 1, where adjustments go. */
  public odkpAdjustment(adjustment: AdjustmentData): ODKPAdjustment {
    return this.getRaidTick(1).odkpAdjustment(adjustment, this.ticks[0].uploadDate);
  }

  public addPlayer(name: string, tickNumbers: number[]) {
    this.getRaidTicks(tickNumbers).forEach((t) => t.addPlayer(name));
  }

  public removePlayer(name: string, tickNumbers: number[]) {
    const ticks = this.getRaidTicks(tickNumbers);
    this.assertInAttendance(name, ticks, tickNumbers.length > 0);
    ticks.forEach((t) => t.removePlayer(name));
  }

  public replacePlayer(
    replacer: string,
    replaced: string,
    tickNumbers: number[]
  ) {
    const ticks = this.getRaidTicks(tickNumbers);
    // re-approving a !rep that already went through (e.g. its ✅ was slow to show)
    // is a no-op rather than a "not in attendance" error
    const pending = ticks.filter((t) => !t.hasReplacement(replaced, replacer));
    const named = tickNumbers.length > 0;
    if (named || pending.length === ticks.length) {
      this.assertInAttendance(replaced, pending, named);
    }
    pending.forEach((t) => t.replacePlayer(replacer, replaced));
  }

  /**
   * Without this, a typo'd !rem or !rep silently changes nothing but is still approved.
   * Named ticks must all include the player; with no ticks named, at least one must.
   */
  private assertInAttendance(name: string, ticks: RaidTick[], named: boolean) {
    const missing = ticks.filter((t) => !t.hasPlayer(name));
    if (!named && missing.length === ticks.length) {
      throw new Error(`${name} is not in attendance on any tick`);
    }
    if (named && missing.length > 0) {
      throw new Error(
        `${name} is not in attendance on tick ${missing
          .map((t) => t.data.tickNumber)
          .join(", ")}`
      );
    }
  }

  public getEventForTick(tickNumber: number) {
    const tick = this.getRaidTick(tickNumber);
    if (tick && tick.data.event) {
      return tick.data.event;
    }
  }

  private getRaidTicks(tickNumbers: number[]): RaidTick[] {
    return (tickNumbers.length === 0 ? this.allTickNumbers : tickNumbers).map(
      (t) => this.getRaidTick(t)
    );
  }

  public updateRaidTick(
    event: RaidValue,
    value: number,
    tick?: number,
    note?: string,
    eqDkpEvent?: RaidEventData
  ) {
    const tickNumbers = tick ? [tick] : this.allTickNumbers;
    tickNumbers.forEach((t) =>
      this.getRaidTick(t).update(event, value, note, eqDkpEvent)
    );
    return tickNumbers;
  }

  private get allTickNumbers(): number[] {
    return this.ticks.map((t) => t.data.tickNumber);
  }

  private getRaidTick(tickNumber: number): RaidTick {
    const raidTick = this.ticks[tickNumber - 1];
    if (!raidTick) {
      throw new Error(`Could not find a raid tick matching ${tickNumber}`);
    }
    return raidTick;
  }

  private getAttendanceMap() {
    return this.allAttendees.reduce((m, a) => {
      m[a] = this.ticks
        .map((tick, tickIndex) => ({ tick, tickNumber: tickIndex + 1 }))
        .filter(({ tick }) => tick.data.attendees.includes(a))
        .map(({ tickNumber }) => tickNumber);
      return m;
    }, {} as { [attendee: string]: number[] });
  }

  private get attendance(): string {
    const attendanceMap = this.getAttendanceMap();
    const sorted = Object.keys(attendanceMap).sort();
    const labels = sorted.map((name) => this.labelAttendee(name));
    // botpilot labels like "Iceburgh [Pumped]" can be longer than any name
    const width = Math.max(
      this.firstColumnLength + SECOND_COLUMN_LENGTH + 1,
      ...labels.map(([first]) => first.length)
    );
    return `--- Attendance (${sorted.length}) ---
${sorted
        .flatMap((name, i) => {
          const [first, ...more] = labels[i];
          // further bots are indented under the name, without the tick numbers
          return [
            this.renderAttendee(first.padEnd(width), attendanceMap[name]),
            ...more.map((bots) => `+   ${bots}`),
          ];
        })
        .join("\n")}`;
  }

  /**
   * Prefer the class from the sheet's /who lines, which covers bots and anonymous
   * players. Fall back to OpenDKP for players added later via !add or !rep.
   */
  private getClass(name: string): string | undefined {
    for (const t of this.ticks) {
      const cls = t.data.classes?.[name];
      if (cls) {
        return cls;
      }
    }
    return odkpCharacterCache.get(capitalize(name))?.Class;
  }

  /**
   * The attendee's lines, e.g. ["Iceburgh [Pumped]"] when Iceburgh replaced their bot Pumped, or
   * ["Iceburgh [Pumped,", "Zapped, Buffed,", "Healed]"] when they replaced four, so a botpilot's
   * bots don't widen every line of the attendance.
   */
  private labelAttendee(name: string): [string, ...string[]] {
    const [first, ...more] = uniq(
      compact(this.ticks.map((t) => t.getReplaced(name)))
    );
    if (!first) {
      return [name];
    }
    const rest = chunk(more, BOTS_PER_LINE).map((bots) => bots.join(", "));
    // one pair of brackets around all of them, with a comma ending each line before the last
    const end = (last: boolean) => (last ? "]" : ",");
    return [
      `${name} [${first}${end(rest.length === 0)}`,
      ...rest.map((bots, i) => `${bots}${end(i === rest.length - 1)}`),
    ];
  }

  private get allAttendees() {
    return flatMap(this.ticks, (t) => t.data.attendees);
  }

  private get allAdjustees() {
    return this.getRaidTick(1).data.adjustments?.map((a) => a.player) || [];
  }

  private renderAttendee(attendee: string, tickNumbers: number[]): string {
    return `+ ${attendee} (${tickNumbers.join(", ")})`;
  }
}
