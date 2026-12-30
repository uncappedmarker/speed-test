import assert from "node:assert/strict";
import test from "node:test";
import mysql from "mysql2/promise";
import { loadConfig } from "../src/config.ts";
import { createLogger } from "../src/logger.ts";
import { runTest } from "../src/run-test.ts";

const env = {
	MACHINE_ID: "1", DB_HOST: "db", DB_USER: "user", DB_PASSWORD: "dummy", DB_NAME: "tests",
};
const url = "https://hc-ping.com/example";
const log = createLogger("fatal");

test("optional ping URL is validated without exposing it", () => {
	assert.equal(loadConfig(env).pingUrl, undefined);
	assert.equal(loadConfig({ ...env, HC_PING_URL: " " }).pingUrl, undefined);
	assert.throws(() => loadConfig({ ...env, HC_PING_URL: "bad" }), /HC_PING_URL/);
});

for (const scenario of [
	"success", "disabled", "test failure", "connect", "insert", "commit", "end",
	"warning", "diagnostics unavailable", "no rows", "aborted", "HTTP error", "network error",
]) {
	test(`success ping: ${scenario}`, async t => {
		const events: string[] = [];
		const controller = new AbortController();
		const config = loadConfig({ ...env, HC_PING_URL: scenario === "disabled" ? undefined : url });
		function step(name: string) {
			events.push(name);
			if (scenario === name) throw new Error(name);
		}
		t.mock.method(mysql, "createConnection", async () => {
			step("connect");
			return {
				async execute(sql: string, values: unknown[]) {
					if (sql.includes("test_results")) {
						assert.deepEqual(values.slice(0, 3), ["12345678.346", "987654.321", "3.000"]);
					}
					step(sql.includes("test_failures") ? "failure record" : "insert");
					return [{
						affectedRows: scenario === "no rows" ? 0 : 1,
						warningStatus: ["warning", "diagnostics unavailable"].includes(scenario) ? 2 : 0,
					}];
				},
				async query(sql: string) {
					step(sql);
					if (scenario === "diagnostics unavailable") throw new Error("unavailable");
					return [[{ Level: "Note", Code: 1265, Message: "Data truncated for column 'download' at row 1" }]];
				},
				async commit() { step("commit"); },
				async end() {
					step("end");
					if (scenario === "aborted") controller.abort();
				},
			};
		});
		const warnings = t.mock.method(log, "warn", () => {});
		const ping = t.mock.method(globalThis, "fetch", async (target: string) => {
			events.push(target);
			if (scenario === "network error") throw new Error("unreachable");
			return new Response(null, { status: scenario === "HTTP error" ? 500 : 200 });
		});
		const task = runTest(config, log, controller.signal, async () => {
			if (scenario === "test failure") throw new Error("failed");
			return { uuid: "id", isp: "ISP", timestamp: "2026-12-29 17:51:51", download: 12345678.34567, upload: 987654.32109, ping: 3 };
		});
		if (["connect", "insert", "commit", "end"].includes(scenario)) {
			await assert.rejects(task, { message: scenario });
		} else {
			assert.equal(await task, ["success", "disabled"].includes(scenario));
		}
		if (["success", "network error", "HTTP error"].includes(scenario)) {
			assert.deepEqual(events, ["connect", "insert", "commit", "end", url]);
		} else {
			assert.equal(ping.mock.callCount(), 0);
		}
		if (["warning", "diagnostics unavailable"].includes(scenario)) {
			assert.deepEqual(events, ["connect", "insert", "SHOW WARNINGS LIMIT 10", "commit", "end"]);
			if (scenario === "warning") {
				assert.deepEqual(warnings.mock.calls[0].arguments[0], {
					details: [{ level: "Note", code: 1265, column: "download" }],
				});
			}
		}
		if (scenario === "test failure") assert.ok(events.includes("failure record"));
	});
}
