import type Logger from "bunyan";
import type { Config } from "./config.ts";
import { saveFailure, saveResult, withDatabase } from "./database.ts";
import { measure } from "./speedtest.ts";

export async function runTest(config: Config, log: Logger, signal: AbortSignal, test = measure) {
	log.info("Starting speed test");
	let result;
	try {
		result = await test(signal);
	} catch (error) {
		if (signal.aborted) return false;
		const message = error instanceof Error ? error.message : "Speed test failed";
		log.error({ reason: message }, "Speed test failed");
		await withDatabase(config, db => saveFailure(db, config.machineId, message));
		return false;
	}

	const [insert] = await withDatabase(config, async db => {
		const response = await saveResult(db, config.machineId, result);
		// Require acknowledgement even when the server disables autocommit.
		await db.commit();
		return response;
	});
	if (insert.affectedRows !== 1 || insert.warningStatus !== 0) {
		log.error({ rows: insert.affectedRows, warnings: insert.warningStatus }, "Unexpected insert result");
		return false;
	}
	log.info({ uuid: result.uuid }, "Saved speed test");
	if (!config.pingUrl) return true;
	if (signal.aborted) return false;

	try {
		const response = await fetch(config.pingUrl, {
			redirect: "error",
			signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
		});
		await response.body?.cancel();
		if (!response.ok) {
			log.error({ status: response.status }, "Healthchecks ping failed");
			return false;
		}
		return true;
	} catch {
		// Network errors can contain the secret URL.
		log.error("Healthchecks ping failed");
		return false;
	}
}
