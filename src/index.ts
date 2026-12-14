import { ChannelType, Client, Events, FetchMemberOptions, GatewayIntentBits, Guild, Partials, RESTEvents } from "discord.js";
import { interactionCreateListener } from "./listeners/interaction-create-listener";
import { guildId, token } from "./config";
import { readyListener } from "./listeners/ready-listener";
import { messageReactionAddListener } from "./listeners/message-reaction-add-listener";
import { registerSlashCommands } from "./listeners/register-commands";
import { guildMemberAddListener } from "./features/gatehouse/guild-member-add-listener";
import { guildMemberLeaveListener } from "./features/removed/guild-member-leave-listener";
import { messageCreateListener } from "./listeners/message-create-listener";
import https from "https";
import {
  guildScheduledEventListener,
  guildScheduledEventStartedListener,
} from "./listeners/guild-scheduled-event-listener";
import {
  redisChannels,
  redisClient,
  redisListener,
  redisListenerConnected,
} from "./redis/client";
import { updateRaidReport } from "./features/dkp-records/update/update-raid-report";
import { guildMemberUpdateListener } from "./listeners/guild-member-update-listener";
import "reflect-metadata";
import { PrismaClient } from "@prisma/client";
import { describeError, reportError, stopping } from "./shared/error-reports";
import { log } from "./shared/logger";
import { openDkpService } from "./services/openDkpService";
import { accounts } from "./services/accounts";
import { MINUTES } from "./shared/time";
import { PublicSheetService } from "./services/sheet-updater/public-sheet";

// Global
https.globalAgent.maxSockets = 5;

export const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildPresences,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.GuildScheduledEvents,
    GatewayIntentBits.GuildVoiceStates,
  ],
  partials: [Partials.Message, Partials.Reaction],
});

export const getChannel = async (channelId: string) => {
  const guild = await getGuild();
  const channel = await guild.channels.fetch(channelId);
  if (!channel) {
    throw new Error(`Channel ${channelId} does not exist`);
  }
  return channel;
};

export const getTextChannel = async (channelId: string) => {
  const channel = await getChannel(channelId);
  if (channel.type !== ChannelType.GuildText) {
    throw new Error(`Channel ${channelId} is not a text channel`);
  }
  return channel;
};

let cachedGuild: Guild | null = null;

export const getGuild = async (): Promise<Guild> => {
  if (cachedGuild) return cachedGuild;
  const guilds = await client.guilds.fetch();
  const guild = await guilds.get(guildId)?.fetch();
  if (!guild) throw new Error("Could not fetch guild");
  cachedGuild = guild;
  return guild;
};

export const getMembers = async () => {
  const guild = await getGuild();
  if (guild.members.cache.size < guild.memberCount) {
    await guild.members.fetch();
  }
  return [...guild.members.cache.values()];
};

export const getMember = async (userId: string, withPresences = false) => {
  const guild = await getGuild();
  
  const cached = guild.members.cache.get(userId);
  if (cached && (!withPresences || cached.presence !== null)) {
    return cached;
  }

  return guild.members.fetch({ user: userId, withPresences });
};

export const getRoles = async () => {
  const guild = await getGuild();
  return await guild.roles.fetch();
};

openDkpService.generateToken().then(() => {
  openDkpService.initializeData();
});
setInterval(() => {
  log("Reauthenticating with OpenDKP (token refresh)");
  openDkpService.generateToken();
}, 1500000);

process.on("unhandledRejection", (reason: any, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
  reportError({
    source: "worker",
    ...describeError(reason),
    feature: "unknown: it escaped every handler (see Just before for what led up to it)",
    outcome: "Unknown: the bot kept running, but whatever was waiting on this gave up partway.",
  });
});
process.on("uncaughtException", (err) => {
  // Report, then exit as Node would have; Dokku starts the bot again.
  console.error(err);
  const exit = () => process.exit(1);
  setTimeout(exit, 5000).unref();
  reportError({
    source: "worker",
    ...describeError(err),
    feature: "unknown: it escaped every handler (see Just before for what led up to it)",
    outcome: "The bot crashed and Dokku restarted it: every member's command was dropped until it was back.",
  }).finally(exit);
});

const shutdown = async (signal: string) => {
  log(`Received ${signal}, shutting down gracefully...`);
  stopping(signal);

  try {
    client.destroy();
    log("Discord client destroyed.");
  } catch (err) {
    console.error("Error destroying Discord client:", err);
  }

  try {
    await redisListener.quit();
    await redisClient.quit();
    log("Redis connections closed.");
  } catch (err) {
    console.error("Error closing Redis connections:", err);
  }

  try {
    await prismaClient.$disconnect();
    log("Prisma disconnected.");
  } catch (err) {
    console.error("Error disconnecting Prisma:", err);
  }

  log("Shutdown complete.");
  process.exit(0);
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

client.login(token);
client.on("interactionCreate", interactionCreateListener);
client.on("messageReactionAdd", messageReactionAddListener);
client.on("messageCreate", messageCreateListener);
client.on("guildMemberAdd", guildMemberAddListener);
client.on("guildMemberRemove", guildMemberLeaveListener);
client.on("guildMemberUpdate", guildMemberUpdateListener);
client.on("guildScheduledEventCreate", guildScheduledEventListener);
client.on("guildScheduledEventDelete", guildScheduledEventListener);
client.on("guildScheduledEventUpdate", guildScheduledEventListener);
client.on("guildScheduledEventUpdate", guildScheduledEventStartedListener);
client.on(Events.ClientReady, readyListener);
// discord.js queues requests silently when Discord rate limits them; log it so slow reactions can be traced
client.rest.on(RESTEvents.RateLimited, ({ route, timeToReset, global }) =>
  log(`Discord rate limited ${global ? "globally" : route} for ${timeToReset}ms`)
);

registerSlashCommands();

redisListenerConnected
  .then(() =>
    redisListener.pSubscribe(redisChannels.raidReportChange(), updateRaidReport)
  )
  .catch((err) => console.error("Could not subscribe to raid report changes", err));

export const prismaClient = new PrismaClient();
prismaClient.$connect();

export const publicSheetService = new PublicSheetService();

log("Listening...");
