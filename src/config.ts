import dotenv from "dotenv";

dotenv.config();

export const {
  DATABASE_URL,
  SSL,
  REDIS_URL,
  token,
  clientId,
  castleDkpTokenRO,
  castleDkp2TokenRW,
  castleDkpAuctionRaidId,
  castleDkpBonusesCharId,
  openDkpUsername,
  openDkpPassword,
  openDkpDomain,
  openDkpSiteClientId,
  openDkpAuthClientId,
  openDkpClientName,
  openDkpAuctionRaidId,
  openDkpVerboseLogging,
  enableEqDkpPlus,
  sharedCharactersGoogleSheetId,
  publicCharactersGoogleSheetId,
  raidValuesGoogleSheetId,
  commandSuffix,
  guildId,
  guardRoleId,
  dkpDeputyRoleId,
  officerRoleId,
  jewelerRoleId,
  bankerRoleId,
  raiderRoleId,
  inactiveRaiderRoleId,
  noBotsRoleId,
  noBotWizardsRoleId,
  knightRoleId,
  trackerRoleId,
  reinforcementsRoleId,
  castleRoleId,
  membersAndAlliesRoleId,
  competitorRoleId,
  ancientBloodRoleId,
  freyasChariotRoleId,
  blackLotusRoleId,
  akatsukiRoleId,
  raidScheduleChannelId,
  auctionChannelId,
  bankRequestsChannelId,
  jewelryChannelId,
  rolesChannelId,
  raiderEnlistmentChannelId,
  gatehouseChannelId,
  removedChannelId,
  inviteListChannelId,
  dkpRecordsChannelId,
  dkpBonusesChannelId,
  applicationsChannelId,
  officerVotesChannelId,
  requestDumpThreadId,
  startedRaidsDumpThreadId,
  raiderEnlistedThreadId,
  bankInventoryChannelId,
  bankTransactionsChannelId,
  bankOfficeChannelId,
  guardOfficeChannelId,
  raidBotsChannelId,
  GOOGLE_CLIENT_EMAIL,
  GOOGLE_PRIVATE_KEY,
  GOOGLE_KEY_FILE,
  bankGoogleDriveFolderId,
  bankWebUrl,
  modRoleId,
  batphoneChannelId,
  wakeupChannelId,
  botEmbedChannelId,
  trackingStatusChannelId,
  SPAWN_TIMER_DATABASE_URL,
  TIMER_COMMAND_CHANNEL_ID,
  TIMER_CHANNEL_ID,
  TIMER_ALERT_CHANNEL_ID,
  TIMER_CHANNEL_REFRESH_RATE,
  TIMER_ALERT_CHANNEL_REFRESH_RATE,
  TIMER_CHANNEL_WEBHOOK_URL,
  TIMER_EXPORT_SHEET_ID,
  EARTHQUAKE_ALERT_CHANNEL_ID,
  EARTHQUAKE_ALERT_MESSAGE,
  TZ,
  USE_EVERYONE_ALERT,
  USE_DISCORD_TIMESTAMPS,
  SHOW_FUTURE_WINDOW,
  CONDENSE_FUTURE_WINDOW,
  RTE_REQUIRE_OPEN_TARGET,
  eqnotifyChannelId,
  raidChatChannelId,
  TELEGRAM_BOT_TOKEN,
  blockApiUrl,
  blockApiKey,
} = process.env as {
  /**
   * [Optional] PostgreSQL DB connection URL. Defaults to gitpod development DB.
   */
  DATABASE_URL?: string;
  /**
   * [Optional] Whether or not the server supports SSL connections. If unset, SSL is used. The development server sets it automatically.
   */
  SSL?: "false";

  /**
   * [Optional] Redis connection URL. Defaults to gitpod development instance.
   */
  REDIS_URL?: string;

  /**
   * Discord bot OAuth2 token.
   */
  token: string;
  /**
   * Discord bot OAuth2 client ID.
   */
  clientId: string;

  /**
   * CastleDKP.com admin read-only access token.
   */
  castleDkpTokenRO?: string;

  /**
   * castledkp.vercel.app read/write token
   */
  castleDkp2TokenRW?: string;
  /*
   * opendkp.com username
   */
  openDkpUsername?: string;
  /*
   * opendkp.com password
   */
  openDkpPassword?: string;
  /*
   * opendkp.com subdomain
   */
  openDkpDomain?: string;

  /*
   * opendkp.com site client id
   */
  openDkpSiteClientId?: string;

  /*
   * opendkp.com auth client id
   */
  openDkpAuthClientId?: string;

  /*
   * opendkp.com client name (subdomain)
   */
  openDkpClientName?: string;

  /*
   * opendkp.com auction raid id
   */
  openDkpAuctionRaidId?: string;

  /*
   * opendkp.com verbose logging mode
   */
  openDkpVerboseLogging?: string;

  /*
   * Whether to enable EQ DKP Plus uploads
   */
  enableEqDkpPlus?: string;

  /**
   * CastleDKP.com Raid ID for DKP auctions.
   */
  castleDkpAuctionRaidId?: string;

  /**
   * CastleDKP.com DKP Bonuses character ID.
   */
  castleDkpBonusesCharId?: string;

  /**
   * ID of Google Spreadsheet with shared character details.
   *
   * Expected columns by index are defined in TODO
   */
  sharedCharactersGoogleSheetId?: string;

  /*
   * Publically accessible bot info sheet
   */
  publicCharactersGoogleSheetId?: string;

  /*
   * Raid values sheet id
   */
  raidValuesGoogleSheetId?: string;

  /**
   * [Optional] Custom suffix for all Discord commands. Useful for running multiple instances of the bot in the same server simultaneously.
   */
  commandSuffix?: string;

  /**
   * Discord server ID.
   */
  guildId: string;

  // Volunteer role IDs
  guardRoleId: string;
  dkpDeputyRoleId: string;
  officerRoleId: string;
  jewelerRoleId: string;
  bankerRoleId: string;
  knightRoleId: string;
  modRoleId: string;
  trackerRoleId: string;

  // Raider role IDs
  raiderRoleId: string;
  inactiveRaiderRoleId: string;
  reinforcementsRoleId: string;
  noBotsRoleId: string;
  noBotWizardsRoleId: string;

  // Guild role IDs
  membersAndAlliesRoleId: string;
  castleRoleId: string;
  competitorRoleId: string;
  ancientBloodRoleId: string;
  freyasChariotRoleId: string;
  blackLotusRoleId: string;
  akatsukiRoleId: string;

  // Channel IDs
  raidScheduleChannelId: string;
  auctionChannelId: string;
  bankRequestsChannelId: string;
  jewelryChannelId: string;
  rolesChannelId: string;
  raiderEnlistmentChannelId: string;
  gatehouseChannelId: string;
  removedChannelId: string;
  inviteListChannelId: string;
  dkpRecordsChannelId: string;
  dkpBonusesChannelId: string;
  applicationsChannelId: string;
  officerVotesChannelId: string;
  requestDumpThreadId: string;
  startedRaidsDumpThreadId: string;
  raiderEnlistedThreadId: string;
  bankInventoryChannelId: string;
  bankTransactionsChannelId: string;
  bankOfficeChannelId: string;
  guardOfficeChannelId: string;
  raidBotsChannelId: string;
  batphoneChannelId: string;
  wakeupChannelId: string;
  botEmbedChannelId: string;
  trackingStatusChannelId: string;

  // Google Ids
  bankGoogleDriveFolderId: string;

  /**
   * [Optional] The bank site's address, used as its sign-in base. Discord copy links its short link instead.
   */
  bankWebUrl?: string;

  // Google Auth
  GOOGLE_CLIENT_EMAIL: string;
  GOOGLE_PRIVATE_KEY: string;
  GOOGLE_KEY_FILE: string;

  // Spawn timers
  SPAWN_TIMER_DATABASE_URL: string;
  TIMER_COMMAND_CHANNEL_ID: string;
  TIMER_CHANNEL_ID: string;
  TIMER_ALERT_CHANNEL_ID: string;
  TIMER_CHANNEL_REFRESH_RATE: string;
  TIMER_ALERT_CHANNEL_REFRESH_RATE: string;
  TIMER_CHANNEL_WEBHOOK_URL: string;
  /**
   * [Optional] Google Sheet the bot mirrors spawn timers into (read-only
   * export). The sheet must be shared with GOOGLE_CLIENT_EMAIL as an editor.
   */
  TIMER_EXPORT_SHEET_ID?: string;
  TZ: string;
  USE_EVERYONE_ALERT: string;
  USE_DISCORD_TIMESTAMPS: string;
  SHOW_FUTURE_WINDOW: string;
  CONDENSE_FUTURE_WINDOW: string;
  EARTHQUAKE_ALERT_CHANNEL_ID: string;
  EARTHQUAKE_ALERT_MESSAGE: string;

  /**
   * [Optional] When set to "false", users can start RTE sessions on any target
   * without it needing to be opened first. Defaults to requiring an open target.
   */
  RTE_REQUIRE_OPEN_TARGET?: string;

  /**
   * [Optional] Channel EQNotify watches for batphones to match against user
   * tags. Defaults to the batphone channel if unset.
   */
  eqnotifyChannelId?: string;

  /**
   * [Optional] Raid chat. Told when the bot sheet can't be loaded or has rows the bot skips.
   */
  raidChatChannelId?: string;

  /**
   * [Optional] Telegram bot token (from @BotFather) used to deliver EQNotify
   * alerts to Telegram subscribers. If unset, Telegram delivery is disabled.
   */
  TELEGRAM_BOT_TOKEN?: string;

  /**
   * [Optional] The Block API's root, which /price reads /auction prices from. Defaults to where it's
   * hosted now (blockApiRoot).
   */
  blockApiUrl?: string;

  /**
   * [Optional] API key for The Block API, from its Account & API keys page.
   */
  blockApiKey?: string;
};

export const rteRequireOpenTarget = RTE_REQUIRE_OPEN_TARGET !== "false";

/**
 * The Block API's root, without its /v1 or a trailing slash.
 */
export const blockApiRoot = (blockApiUrl || "https://eq.hendel.dev").replace(
  /\/+$/,
  ""
);

/**
 * Channel EQNotify watches for batphones. Falls back to the batphone channel.
 */
export const eqnotifyWatchChannelId = eqnotifyChannelId || batphoneChannelId;
