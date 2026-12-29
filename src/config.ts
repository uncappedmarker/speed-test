import type { LogLevel } from "bunyan";

export function loadConfig(env: NodeJS.ProcessEnv) {
	function required(key: string) {
		const value = env[key];
		if (!value?.trim()) throw new Error(`Missing ${key}`);
		return value;
	}

	function integer(key: string, fallback?: number, max = Number.MAX_SAFE_INTEGER) {
		const raw = env[key] ?? (fallback === undefined ? required(key) : String(fallback));
		const value = Number(raw);
		if (!/^\d+$/.test(raw) || value < 1 || value > max) {
			throw new Error(`${key} must be an integer from 1 to ${max}`);
		}
		return value;
	}

	const pingUrl = env.HC_PING_URL?.trim() || undefined;
	if (pingUrl) {
		const url = URL.parse(pingUrl);
		if (url?.protocol !== "https:" || url.username || url.password) {
			throw new Error("HC_PING_URL must be an HTTPS URL without embedded credentials");
		}
	}

	const level = env.LOG_LEVEL ?? "info";
	if (!["trace", "debug", "info", "warn", "error", "fatal"].includes(level)) {
		throw new Error("Invalid LOG_LEVEL");
	}
	return {
		level: level as LogLevel,
		pingUrl,
		machineId: integer("MACHINE_ID"),
		minute: integer("SPEEDTEST_MINUTE", 7, 59),
		db: {
			host: required("DB_HOST"),
			port: integer("DB_PORT", 3306, 65535),
			database: required("DB_NAME"),
			user: required("DB_USER"),
			password: required("DB_PASSWORD"),
		},
	};
}

export type Config = ReturnType<typeof loadConfig>;
