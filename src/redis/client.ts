import { createClient, SocketClosedUnexpectedlyError } from "redis";
import { REDIS_URL } from "../config";

export const redisChannels = {
  raidReportChange: (threadId = "*") => `raid.${threadId}`,
};

const onError = (err: Error) =>
  err instanceof SocketClosedUnexpectedlyError
    ? null
    : console.error("Redis client error", err);

export const redisClient = createClient({ url: REDIS_URL });
try {
  redisClient.connect();
  SocketClosedUnexpectedlyError;
  redisClient.on("error", onError);
} catch (err) {
  console.error(err);
}

export const redisListener = redisClient.duplicate();
redisListener.on("error", onError);

/**
 * Subscribe only after this resolves. node-redis drops a subscription's message handler if the
 * first connect attempt times out while the subscription is still queued, so every message after
 * fails to decode ("Cannot read properties of undefined (reading 'value')") and is never handled.
 */
export const redisListenerConnected = redisListener.connect();

// flush utility
export const flushKeys = async (pattern: string) => {
  for await (const key of redisClient.scanIterator({
    TYPE: "string", // `SCAN` only
    MATCH: pattern,
    COUNT: 10000,
  })) {
    await redisClient.del(key);
  }
};
