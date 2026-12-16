/**
 * The date of `date` in the time zone of the reader, as `YYYYMMDD`, such as
 * `20261115`. Each finished run sends it to Mimir (`today`).
 */
export function dayKey(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, '0')

	return `${date.getFullYear()}${month}${String(date.getDate()).padStart(2, '0')}`
}
