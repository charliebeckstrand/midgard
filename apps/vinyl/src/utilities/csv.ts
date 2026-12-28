/** The next field of a CSV file, with the comma or the end of the line after it. A quote in a quoted field is written twice. */
const FIELD = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/y

/**
 * Reads a CSV file (RFC 4180) as its rows of fields. A blank line is not a row.
 *
 * @returns The rows, or `undefined` for a text that is not CSV, such as one with a quote that does not end.
 */
export function parseCsv(text: string): string[][] | undefined {
	const rows: string[][] = []

	let row: string[] = []

	for (let at = 0; at < text.length || row.length > 0; ) {
		FIELD.lastIndex = at

		const match = FIELD.exec(text)

		if (match === null) return undefined

		const [whole, quoted, plain = '', end] = match

		row.push(quoted?.replaceAll('""', '"') ?? plain)

		at += whole.length

		if (end === ',') continue

		if (row.some((field) => field !== '')) rows.push(row)

		row = []
	}

	return rows
}
