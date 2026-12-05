import { z } from "zod";

const schema = z.object({
  // ─── Application
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),
  // IPs of reverse proxies allowed to set X-Forwarded-For, comma-separated. Empty = use the socket address.
  TRUSTED_PROXIES: z.string().default(""),

  // ─── Database
  DATABASE_HOST: z.string().min(1),
  DATABASE_PORT: z.coerce.number().int().positive().default(5432),
  DATABASE_DB: z.string().min(1),
  DATABASE_USER: z.string().min(1),
  DATABASE_PASSWORD: z.string().default(""),

  // ─── Redis
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().default(""),
  REDIS_DB: z.coerce.number().int().min(0).default(1),

  // ─── Admin (/admin page: list of registrations). Empty = admin disabled.
  ADMIN_PASSWORD: z.string().default("").refine((v) => v === "" || v.length >= 16, "ADMIN_PASSWORD must be at least 16 characters"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment (see api/.env.example):\n" + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const trustedProxies = new Set(env.TRUSTED_PROXIES.split(",").map((s) => s.trim()).filter(Boolean));

/**
 * Connection options for Bun.SQL, shared by the API and the scripts.
 * Lives in scc-cms's database, inside its own schema: search_path makes every unqualified table
 * (services, registrations, _migrations) resolve to natal.*, never to scc's public tables.
 */
export const SCHEMA = "natal";
export const dbConfig = {
  connection: { search_path: SCHEMA },
  hostname: env.DATABASE_HOST,
  port: env.DATABASE_PORT,
  database: env.DATABASE_DB,
  username: env.DATABASE_USER,
  password: env.DATABASE_PASSWORD,
};

export const redisUrl = `redis://${env.REDIS_PASSWORD ? `:${encodeURIComponent(env.REDIS_PASSWORD)}@` : ""}${env.REDIS_HOST}:${env.REDIS_PORT}/${env.REDIS_DB}`;
