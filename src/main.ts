import { loadConfig, type Config } from "./config.ts";
import { saveFailure, saveResult, withDatabase } from "./database.ts";
import { createLogger, errorCode } from "./logger.ts";
import { schedule } from "./scheduler.ts";
import { measure } from "./speedtest.ts";
import { upload } from "./upload-json.ts";

const mode = process.argv[2] ?? "once";
let config: Config;
try {
	if (!["scheduled", "once", "upload"].includes(mode)) {
		throw new Error("Expected scheduled, once or upload");
	}
	config = loadConfig(process.env);
} catch (error) {
	createLogger("info").fatal(error instanceof Error ? error.message : "Invalid configuration");
	process.exit(1);
}

const log = createLogger(config.level);
const controller = new AbortController();
const { signal } = controller;
for (const event of ["SIGINT", "SIGTERM"] as const) {
	process.once(event, () => {
		log.info({ event }, "Stopping");
		controller.abort();
	});
}

async function runOnce() {
	log.info("Starting speed test");
	let result;
	try {
		result = await measure(signal);
	} catch (error) {
		if (signal.aborted) return;
		const message = error instanceof Error ? error.message : "Speed test failed";
		log.error({ reason: message }, "Speed test failed");
		await withDatabase(config, db => saveFailure(db, config.machineId, message));
		if (mode === "once") process.exitCode = 1;
		return;
	}
	await withDatabase(config, db => saveResult(db, config.machineId, result));
	log.info({ uuid: result.uuid }, "Saved speed test");
}

log.info({ mode, machine: config.machineId }, "Starting");
try {
	if (mode === "upload") {
		await upload(config, log, signal);
	} else if (mode === "once") {
		await runOnce();
	} else {
		log.info({ minute: config.minute }, "Waiting for hourly speed test");
		await schedule(runOnce, config.minute, signal, error => {
			log.error({ code: errorCode(error) }, "Database write failed");
		});
	}
} catch (error) {
	log.error({ code: errorCode(error) }, "Operation failed");
	process.exitCode = 1;
}
