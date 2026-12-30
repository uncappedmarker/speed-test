import { loadConfig, type Config } from "./config.ts";
import { runTest } from "./run-test.ts";
import { createLogger, errorCode } from "./logger.ts";
import { schedule } from "./scheduler.ts";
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
	const success = await runTest(config, log, signal);
	if (!success && mode === "once") process.exitCode = 1;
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
