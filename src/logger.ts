import bunyan from "bunyan";
import type { Config } from "./config.ts";

export function createLogger(level: Config["level"]) {
	return bunyan.createLogger({ name: "speed-test", level });
}

// Database errors can include connection details and query values.
export function errorCode(error: unknown) {
	return error instanceof Error && "code" in error ? error.code : "UNKNOWN";
}
