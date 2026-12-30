import mysql from "mysql2/promise";
import { randomUUID } from "node:crypto";
import type { Config } from "./config.ts";
import type { Measurement } from "./types/tests.ts";
import { mysqlDateTime } from "./datetime.ts";

export async function withDatabase<T>(config: Config, work: (db: mysql.Connection) => Promise<T>) {
	const db = await mysql.createConnection(config.db);
	try {
		return await work(db);
	} finally {
		await db.end();
	}
}

export async function saveResult(db: mysql.Connection, machine: number, result: Measurement) {
	return db.execute<mysql.ResultSetHeader>(
		`INSERT INTO test_results (download, upload, ping, isp, test_timestamp, from_machine, uuid)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		[
			// Bind exact decimal strings matching test_results DECIMAL(40,3).
			result.download.toFixed(3),
			result.upload.toFixed(3),
			result.ping.toFixed(3),
			result.isp,
			result.timestamp,
			machine,
			result.uuid,
		],
	);
}

export async function saveFailure(db: mysql.Connection, machine: number, message: string) {
	await db.execute(
		`INSERT INTO test_failures (error_message, test_timestamp, from_machine, uuid)
		 VALUES (?, ?, ?, ?)`,
		[message, mysqlDateTime(new Date()), machine, randomUUID()],
	);
}
