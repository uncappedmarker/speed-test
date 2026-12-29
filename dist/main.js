// To be run with a cron job
import bunyan from "bunyan";
const log = bunyan.createLogger({ name: "speed-test" });
import mysql from "mysql2/promise";
import { exec } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mysqlDateTime } from "./datetime.js";
import { randomUUID } from "node:crypto";
import config from "config";
const MACHINE_ID = config.get("machine_id");
// If the machine id isn't a number or is less than 1, throw an error and don't start
if (isNaN(MACHINE_ID) || MACHINE_ID < 1) {
    const errorMessage = `Machine ID is not a number or is less than 1: ${MACHINE_ID}`;
    log.error(errorMessage);
    throw new Error(errorMessage);
}
const ERROR_LOG_FILENAME = "error.log";
const ERROR_LOG = path.resolve("./", ERROR_LOG_FILENAME);
const COMMAND = config.get("command");
const DB_CONFIG = config.get("db");
async function insert(query, values) {
    const connection = await mysql.createConnection(DB_CONFIG);
    try {
        await connection.execute(query, values);
    }
    finally {
        await connection.end();
    }
}
function main() {
    // Assert output error file
    if (!fs.existsSync(ERROR_LOG)) {
        fs.writeFileSync(ERROR_LOG, "", "utf-8");
    }
    exec(COMMAND, (err, stdout, stderr) => {
        saveResult(err, stdout, stderr).catch((error) => {
            log.error({ err: error }, "Failed to save speed test");
            process.exitCode = 1;
        });
    });
}
async function saveResult(err, stdout, stderr) {
    if (err || stderr) {
        // Try to record it
        // Make a unique UUID for the result
        const uuid = randomUUID();
        const insertQuery = `
			INSERT INTO zamboni.test_failures (
				error_message,
				test_timestamp,
				from_machine,
				uuid
			)
			VALUES (?, ?, ?, ?)
		`;
        const values = [
            stderr || err?.message || "unknown error",
            mysqlDateTime(new Date()),
            MACHINE_ID,
            uuid,
        ];
        await insert(insertQuery, values);
        // Yell about it
        log.error({ err, stderr }, `Error @ ${new Date()}`);
        fs.appendFileSync(ERROR_LOG, `${new Date().toString()}: ${stderr}`, "utf-8");
    }
    else {
        const result = JSON.parse(stdout);
        // Make a unique UUID for the result
        const uuid = randomUUID();
        const insertQuery = `
                INSERT INTO zamboni.test_results (
                    download,
                    upload,
                    ping,
                    isp,
				test_timestamp,
                    from_machine,
				uuid
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;
        const values = [
            result.download,
            result.upload,
            result.ping,
            result.client.isp,
            mysqlDateTime(new Date(result.timestamp)),
            MACHINE_ID,
            uuid,
        ];
        await insert(insertQuery, values);
    }
}
log.debug(`Starting speed test @ ${new Date()}`);
main();
