import timers from "node:timers/promises";

export function nextRun(now: Date, minute: number) {
	// Use elapsed minutes to handle repeated hours during daylight saving changes.
	const minutesAhead = (minute - now.getMinutes() + 60) % 60;
	const target = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds()
		+ minutesAhead * 60_000;
	return target < now.getTime() ? target + 3_600_000 : target;
}

export async function schedule(
	run: () => Promise<void>,
	minute: number,
	signal: AbortSignal,
	onError: (error: unknown) => void,
) {
	while (!signal.aborted) {
		const now = new Date();
		const target = nextRun(now, minute);
		try {
			await timers.setTimeout(target - now.getTime(), undefined, { signal });
		} catch (error) {
			if (signal.aborted) return;
			throw error;
		}
		// A suspended container may wake after the scheduled minute.
		if (signal.aborted || new Date().getMinutes() !== minute) continue;
		try {
			await run();
		} catch (error) {
			onError(error);
		}
	}
}
