import { RECORDS_LIMIT } from '../utilities/records-limit'

/**
 * Sends a long list of records in parts of `RECORDS_LIMIT`, one after the other.
 * `onDone` fires after each part, so the page is right after a failure too.
 */
export async function sendInParts<T>(
	records: readonly T[],
	send: (part: readonly T[]) => Promise<void>,
	onDone: (part: readonly T[]) => void,
): Promise<void> {
	for (let start = 0; start < records.length; start += RECORDS_LIMIT) {
		const part = records.slice(start, start + RECORDS_LIMIT)

		await send(part)

		onDone(part)
	}
}
