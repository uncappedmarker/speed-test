import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.ts";
import { mysqlDateTime } from "../src/datetime.ts";
import { parseResult } from "../src/speedtest.ts";
import { nextRun, schedule } from "../src/scheduler.ts";

const env = {
	MACHINE_ID: "2", DB_HOST: "db", DB_NAME: "example",
	DB_USER: "writer", DB_PASSWORD: "fake",
};
const timestamp = "2026-12-29T17:51:51.220173Z";

test("configuration defaults and overrides", () => {
	const config = loadConfig(env);
	assert.equal(config.db.database, "example");
	assert.equal(config.db.port, 3306);
	assert.equal(config.minute, 7);
	assert.equal(loadConfig({ ...env, SPEEDTEST_MINUTE: "42" }).minute, 42);
});

test("reject missing credentials, invalid numbers and levels", () => {
	for (const [key, value] of Object.entries({
		DB_PASSWORD: "", MACHINE_ID: "0", DB_PORT: "65536", LOG_LEVEL: "invalid",
	})) {
		assert.throws(() => loadConfig({ ...env, [key]: value }), new RegExp(key));
	}
});

test("MySQL dates preserve UTC and truncate fractional seconds", () => {
	assert.equal(mysqlDateTime(new Date(timestamp)), "2026-12-29 17:51:51");
	assert.equal(mysqlDateTime(new Date("2025-07-02T14:19:56-04:00")), "2025-07-02 18:19:56");
});

test("both CLI formats preserve raw measurements", () => {
	const live = parseResult(JSON.stringify({
		download: 100, upload: 20, ping: 4, client: { isp: "ISP" }, timestamp,
	}));
	assert.match(live.uuid, /^[a-f0-9-]{36}$/);
	const imported = parseResult(JSON.stringify({
		download: { bandwidth: 100 }, upload: { bandwidth: 20 }, ping: { latency: 4 },
		isp: "ISP", timestamp, result: { id: "original" },
	}), true);
	assert.deepEqual(imported, { ...live, uuid: "original" });
	assert.equal(live.timestamp, "2026-12-29 17:51:51");
	assert.throws(() => parseResult("{}"));
	assert.throws(() => parseResult("invalid"));
});

test("reject the top of the hour and invalid minutes", () => {
	for (const value of ["0", "60", "-1", "1.5", ""]) {
		assert.throws(() => loadConfig({ ...env, SPEEDTEST_MINUTE: value }), /SPEEDTEST_MINUTE/);
	}
});

test("hourly schedule respects the minute boundary and midnight", () => {
	const at = (hour: number, minute: number, ms = 0) => new Date(2026, 11, 29, hour, minute, 0, ms);
	assert.equal(nextRun(at(10, 0), 7), +at(10, 7));
	assert.equal(nextRun(at(10, 7), 7), +at(10, 7));
	assert.equal(nextRun(at(10, 7, 1), 7), +at(11, 7));
	assert.equal(nextRun(at(23, 59), 42), +at(24, 42));
});

test("scheduler waits, recovers from errors and stops on abort", async t => {
	t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: +new Date(2026, 11, 29, 10, 0) });
	const controller = new AbortController();
	t.after(() => controller.abort());
	const events: string[] = [];
	const task = schedule(async () => {
		events.push("start");
		if (events.length === 1) throw new Error("failed");
		controller.abort();
	}, 7, controller.signal, () => events.push("failed"));
	t.mock.timers.tick(419999);
	await Promise.resolve();
	assert.deepEqual(events, []);
	t.mock.timers.tick(1);
	await new Promise(resolve => setImmediate(resolve));
	assert.deepEqual(events, ["start", "failed"]);
	t.mock.timers.tick(3600000);
	await task;
	assert.deepEqual(events, ["start", "failed", "start"]);
});
