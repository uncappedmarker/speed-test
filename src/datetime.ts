// MySQL DATETIME stores whole seconds without a time zone. Keep UTC.
export function mysqlDateTime(date: Date): string {
	return date.toISOString().slice(0, 19).replace("T", " ");
}
