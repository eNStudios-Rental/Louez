import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { endOfDay, format, startOfDay, subDays } from "date-fns";
import { formatInTimeZone } from "date-fns-tz";
import * as orm from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql-proxy";
import * as schema from "@louez/db/schema";

const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90, "6m": 180, "12m": 365 };
const getPeriodConfig = (period) => ({ days: PERIOD_DAYS[period] ?? 30 });

const toSql = (date) => formatInTimeZone(date, "UTC", "yyyy-MM-dd HH:mm:ss.SSS");

/**
 * Loads the real query builders with a minimal SQLite database, without
 * touching app auth or opening a live MySQL connection.
 */
function createTrafficQueries() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.function("JSON_UNQUOTE", (value) => value);
  sqlite.exec(`
    CREATE TABLE products (id TEXT, name TEXT);
    CREATE TABLE page_views (store_id TEXT, session_id TEXT, page_type TEXT, product_id TEXT, created_at TEXT);
    CREATE TABLE storefront_events (store_id TEXT, storefront_event_type TEXT, metadata TEXT, created_at TEXT);
    CREATE TABLE product_stats (store_id TEXT, product_id TEXT, date TEXT, views INTEGER, cart_additions INTEGER);
    CREATE TABLE reservation_items (reservation_id TEXT, product_id TEXT);
    CREATE TABLE reservations (id TEXT, store_id TEXT, reservation_status TEXT, created_at TEXT, source TEXT);
  `);

  const db = drizzle(async (sql, params) => {
    const statement = sqlite.prepare(sql);
    statement.setReturnArrays(true);
    const args = params.map((value) =>
      value instanceof Date ? formatInTimeZone(value, "UTC", "yyyy-MM-dd HH:mm:ss.SSS") : value,
    );
    return { rows: statement.all(...args) };
  });

  const source = readFileSync(new URL("./queries.ts", import.meta.url), "utf8");
  const functions = [...source.matchAll(/export async function (\w+)/g)].map((match) => match[1]);
  // Normalize CRLF so the import-stripping regex also works on Windows checkouts.
  const code = stripTypeScriptTypes(
    source
      .replace(/\r\n/g, "\n")
      .replace(/^import[\s\S]*?;\n/gm, "")
      .replace(/^export /gm, ""),
  );

  const queries = runInNewContext(`${code}; ({${functions.join(",")}})`, {
    ...orm,
    ...schema,
    db,
    format,
    startOfDay,
    endOfDay,
    subDays,
    getPeriodConfig,
    Date,
  });

  return { sqlite, queries };
}

const addReservation = (sqlite, id, status, productId, createdAt, storeId = "store", source = "online") => {
  sqlite
    .prepare("INSERT INTO reservations VALUES (?, ?, ?, ?, ?)")
    .run(id, storeId, status, createdAt, source);
  sqlite.prepare("INSERT INTO reservation_items VALUES (?, ?)").run(id, productId);
};

test("top products aggregate views, cart additions and booked conversions", async () => {
  const { sqlite, queries } = createTrafficQueries();
  const recent = toSql(new Date(Date.now() - 60 * 60 * 1000));

  sqlite.exec(`
    INSERT INTO products VALUES ('p1', 'Kayak'), ('p2', 'Paddle'), ('p3', 'No Views');
  `);

  const insertView = sqlite.prepare(
    "INSERT INTO page_views VALUES (?, 's', 'product', ?, ?)",
  );
  for (let i = 0; i < 4; i++) insertView.run("store", "p1", recent);
  insertView.run("store", "p2", recent);
  insertView.run("other-store", "p1", recent);
  sqlite
    .prepare("INSERT INTO page_views VALUES ('store', 's', 'catalog', 'p1', ?)")
    .run(recent);

  const insertEvent = sqlite.prepare(
    "INSERT INTO storefront_events VALUES ('store', ?, ?, ?)",
  );
  insertEvent.run("product_view", '{"productId":"p1"}', recent);
  insertEvent.run("product_view", '{"productId":"p1"}', recent);
  for (let i = 0; i < 3; i++) insertEvent.run("add_to_cart", '{"productId":"p1"}', recent);
  insertEvent.run("add_to_cart", '{"productId":"p2"}', recent);

  for (const status of [
    "confirmed",
    "pending",
    "ongoing",
    "completed",
    "rejected",
    "quote",
    "declined",
    "cancelled",
  ]) {
    addReservation(sqlite, `r-${status}`, status, "p1", recent);
  }
  addReservation(sqlite, "r-p2", "confirmed", "p2", recent);
  addReservation(sqlite, "r-other-store", "confirmed", "p1", recent, "other-store");
  addReservation(sqlite, "r-manual", "confirmed", "p1", recent, "store", "manual");
  addReservation(sqlite, "r-marketplace", "confirmed", "p1", recent, "store", "marketplace");
  addReservation(sqlite, "r-phone", "confirmed", "p1", recent, "store", "phone");

  const products = await queries.getTopProductsByViews("store", "30d");

  assert.deepEqual(JSON.parse(JSON.stringify(products)), [
    {
      productId: "p1",
      productName: "Kayak",
      views: 6,
      cartAdditions: 3,
      conversions: 4,
    },
    {
      productId: "p2",
      productName: "Paddle",
      views: 1,
      cartAdditions: 1,
      conversions: 1,
    },
  ]);
});

test("top products combine old product stats with raw events in the retention window", async () => {
  const { sqlite, queries } = createTrafficQueries();
  const recent = toSql(new Date(Date.now() - 60 * 60 * 1000));
  const old = toSql(new Date(Date.now() - 120 * 24 * 60 * 60 * 1000));

  sqlite.exec(`
    INSERT INTO products VALUES ('p1', 'Kayak'), ('p2', 'Paddle');
  `);

  const insertView = sqlite.prepare(
    "INSERT INTO page_views VALUES ('store', 's', 'product', ?, ?)",
  );
  for (let i = 0; i < 4; i++) insertView.run("p1", recent);
  insertView.run("p2", recent);
  insertView.run("p1", old);

  const insertEvent = sqlite.prepare(
    "INSERT INTO storefront_events VALUES ('store', ?, ?, ?)",
  );
  insertEvent.run("product_view", '{"productId":"p1"}', recent);
  insertEvent.run("product_view", '{"productId":"p1"}', recent);
  for (let i = 0; i < 3; i++) insertEvent.run("add_to_cart", '{"productId":"p1"}', recent);
  insertEvent.run("add_to_cart", '{"productId":"p2"}', recent);

  sqlite.exec(`
    INSERT INTO product_stats VALUES
      ('store', 'p1', '${old}', 100, 7),
      ('store', 'p2', '${old}', 50, 2);
  `);
  addReservation(sqlite, "r-p1", "confirmed", "p1", recent);

  const products = await queries.getTopProductsByViews("store", "6m");

  assert.deepEqual(JSON.parse(JSON.stringify(products)), [
    {
      productId: "p1",
      productName: "Kayak",
      views: 106,
      cartAdditions: 10,
      conversions: 1,
    },
    {
      productId: "p2",
      productName: "Paddle",
      views: 51,
      cartAdditions: 3,
      conversions: 0,
    },
  ]);
});
