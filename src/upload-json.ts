import { readdir, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import type { RowDataPacket } from "mysql2";
import type Logger from "bunyan";
import type { Config } from "./config.ts";
import { saveResult, withDatabase } from "./database.ts";
import { errorCode } from "./logger.ts";
import { parseResult } from "./speedtest.ts";

export async function upload(config: Config, log: Logger, signal: AbortSignal) {
	const files = (await readdir("tests")).filter(file => file.endsWith(".json"));
	if (!files.length) return;
	await withDatabase(config, async db => {
		for (const file of files) {
			if (signal.aborted) break;
			const path = join("tests", file);
			try {
				const result = parseResult(await readFile(path, "utf8"), true);
				const [rows] = await db.execute<RowDataPacket[]>(
					"SELECT 1 FROM test_results WHERE from_machine = ? AND uuid = ? LIMIT 1",
					[config.machineId, result.uuid],
				);
				if (!rows.length) await saveResult(db, config.machineId, result);
				await unlink(path);
				log.info({ file }, rows.length ? "Skipped duplicate" : "Imported");
			} catch (error) {
				log.error({ file, code: errorCode(error) }, "Import failed");
				process.exitCode = 1;
			}
		}
	});
}
