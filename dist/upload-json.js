// To be run with a cron job
import bunyan from "bunyan";
const log = bunyan.createLogger({ name: "speed-test" });
import mysql from "mysql2/promise";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { mysqlDateTime } from "./datetime.js";
import config from "config";
const MACHINE_ID = config.get("machine_id");
// If the machine id isn't a number or is less than 1, throw an error and don't start
if (isNaN(MACHINE_ID) || MACHINE_ID < 1) {
    const errorMessage = `Machine ID is not a number or is less than 1: ${MACHINE_ID}`;
    log.error(errorMessage);
    throw new Error(errorMessage);
}
const DB_CONFIG = config.get("db");
async function createConnection() {
    const connection = await mysql.createConnection(DB_CONFIG);
    return connection;
}
const TESTS_DIR = path.resolve("./tests");
if (!fs.existsSync(TESTS_DIR)) {
    log.error(`Tests directory does not exist: ${TESTS_DIR}`);
    process.exit(1);
}
async function main() {
    const connection = await createConnection();
    const files = fs.readdirSync(TESTS_DIR);
    for (const file of files) {
        if (!file.endsWith(".json"))
            continue;
        const filePath = path.join(TESTS_DIR, file);
        let data;
        try {
            const content = fs.readFileSync(filePath, "utf-8");
            data = JSON.parse(content);
        }
        catch (err) {
            console.error(`Failed to read or parse ${file}:`, err);
            continue;
        }
        const uuid = data?.result?.id || randomUUID();
        // Check for existence
        const [results] = await connection.execute("SELECT 1 FROM zamboni.test_results WHERE from_machine = ? AND uuid = ? LIMIT 1", [MACHINE_ID, uuid]);
        if (results.length > 0) {
            console.log(`Entry already exists for machine_id=${MACHINE_ID}, uuid=${uuid}. Skipping ${file}`);
            fs.unlinkSync(filePath);
            continue;
        }
        // Use the same insert query as main.ts (adjust columns as needed)
        try {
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
                data.download.bandwidth,
                data.upload.bandwidth,
                data.ping.latency,
                data.isp,
                mysqlDateTime(new Date(data.timestamp)),
                MACHINE_ID,
                uuid,
            ];
            await connection.execute(insertQuery, values);
            console.log(`Inserted ${file}`);
            fs.unlinkSync(filePath);
        }
        catch (err) {
            console.error(`Failed to insert ${file}:`, err);
        }
    }
    await connection.end();
}
main().catch((err) => {
    console.error("Fatal error:", err);
    process.exit(1);
});
