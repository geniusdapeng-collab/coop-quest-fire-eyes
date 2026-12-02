import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  json,
  int,
  // bigint,
} from "drizzle-orm/mysql-core";

// TODO: Add your tables here. See docs/Database.md for schema examples and patterns.
//
// Example:
// export const posts = mysqlTable("posts", {
//   id: serial("id").primaryKey(),
//   title: varchar("title", { length: 255 }).notNull(),
//   content: text("content"),
//   createdAt: timestamp("created_at").notNull().defaultNow(),
// });
//
// Note: FK columns referencing a serial() PK must use:
//   bigint("columnName", { mode: "number", unsigned: true }).notNull()

export const fireRuns = mysqlTable("fire_runs", {
  id: varchar("id", { length: 64 }).primaryKey(),
  seed: varchar("seed", { length: 64 }).notNull(),
  revision: int("revision").notNull().default(1),
  chapter: int("chapter").notNull().default(1),
  salary: int("salary").notNull(),
  state: json("state").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
})

export type FireRunRow = typeof fireRuns.$inferSelect
export type InsertFireRunRow = typeof fireRuns.$inferInsert
