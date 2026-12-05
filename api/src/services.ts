import { RedisClient, SQL } from "bun";
import { dbConfig, redisUrl } from "./env";

// Bun's built-in clients: no ORM or driver dependencies. All connect lazily.

// prepare:false keeps queries working behind PgBouncer in transaction mode.
export const sql = new SQL({ ...dbConfig, prepare: false, max: 10 });

// No offline queue: while Redis is down, commands fail at once and the limit is skipped, instead of every request
// waiting out the reconnect backoff. That also turns off the lazy connect, hence connect() here.
export const redis = new RedisClient(redisUrl, { connectionTimeout: 2000, enableOfflineQueue: false });
void redis.connect().catch(() => {});

/** Gives back one attempt taken by allow() (e.g. the guess was right). Never leaves a negative, TTL-less key. */
export async function refund(key: string) {
  try {
    if ((await redis.decr(`natal:rl:${key}`)) < 0) await redis.del(`natal:rl:${key}`);
  } catch {
    // Redis down: allow() failed open too, nothing to give back.
  }
}

/**
 * Fixed-window rate limit. Returns true when the request may proceed.
 * ponytail: fails open if Redis is down, so registration keeps working; switch to
 * fail-closed if abuse ever matters more than availability.
 */
export async function allow(key: string, limit: number, windowSec: number) {
  const k = `natal:rl:${key}`;
  try {
    // SET NX EX first: the key carries a TTL even if INCR then fails.
    await redis.send("SET", [k, "0", "EX", String(windowSec), "NX"]);
    const n = await redis.incr(k);
    // 1 means the key expired between SET and INCR and INCR recreated it without a TTL: put one back.
    if (n === 1) await redis.expire(k, windowSec);
    return n <= limit;
  } catch (err) {
    if (!redis.connected) redis.connect().catch(() => {}); // the client stops retrying after a while; try again
    console.warn("rate limit skipped, redis unavailable:", (err as Error).message);
    return true;
  }
}
