import { bigserial, pgTable, text, timestamp, bigint, varchar } from "drizzle-orm/pg-core";

/**
 * Server-side download history. Kept deliberately small: the Vault (file bytes)
 * lives in the browser's IndexedDB so it keeps working offline, while this table
 * persists an auditable record of transfers across devices and sessions.
 */
export const downloads = pgTable("downloads", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  url: varchar("url", { length: 2048 }).notNull(),
  filename: varchar("filename", { length: 255 }).notNull(),
  mime: varchar("mime", { length: 128 }),
  kind: varchar("kind", { length: 16 }).notNull(),
  bytes: bigint("bytes", { mode: "number" }),
  status: varchar("status", { length: 16 }).notNull(), // complete | failed | canceled
  platform: varchar("platform", { length: 64 }),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Platform integration registry. Rows are seeded idempotently from the static
 * catalogue in src/lib/platforms.ts so the app works on a fresh database.
 */
export const platforms = pgTable("platforms", {
  id: varchar("id", { length: 64 }).primaryKey(),
  name: varchar("name", { length: 64 }).notNull(),
  hosts: text("hosts").array().notNull(),
  policy: varchar("policy", { length: 24 }).notNull(), // direct | official-api | unsupported
  summary: text("summary").notNull(),
  alternative: text("alternative"),
  docsUrl: text("docs_url"),
});

export type DownloadRow = typeof downloads.$inferSelect;
export type PlatformRow = typeof platforms.$inferSelect;
