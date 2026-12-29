import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { mysqlDateTime } from "./datetime.ts";
import type { Measurement } from "./types/tests.ts";

export function parseResult(json: string, imported = false): Measurement {
	const data = JSON.parse(json);
	const download = imported ? data?.download?.bandwidth : data?.download;
	const upload = imported ? data?.upload?.bandwidth : data?.upload;
	const ping = imported ? data?.ping?.latency : data?.ping;
	const isp = imported ? data?.isp : data?.client?.isp;
	const uuid = (imported && data?.result?.id) || randomUUID();
	if (![download, upload, ping].every(Number.isFinite) ||
		typeof isp !== "string" || typeof uuid !== "string" ||
		typeof data.timestamp !== "string" || !Number.isFinite(Date.parse(data.timestamp))) {
		throw new Error("Invalid speed test result");
	}
	return { download, upload, ping, isp, uuid, timestamp: mysqlDateTime(new Date(data.timestamp)) };
}

export async function measure(signal: AbortSignal) {
	const { stdout, stderr } = await promisify(execFile)("speedtest-cli", ["--json"], {
		signal, timeout: 180_000, env: { PATH: process.env.PATH, HOME: process.env.HOME },
	});
	if (stderr) throw new Error(stderr.trim());
	return parseResult(stdout);
}
