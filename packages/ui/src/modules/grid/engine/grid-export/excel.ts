import { Zip, ZipDeflate, strToU8 } from 'fflate'
import { downloadBlob } from '../../../../core/download-blob'
import { DAY } from '../../../../utilities/time-units'
import { toUtcDay, utcWallDate } from '../../../../utilities/wall-date'
import type { GridColumn } from '../../types'
import { readDate } from '../grid-range/paste'
import { readIsoDay } from '../grid-range/series'
import { cellText, escapeXml, exportFields } from './accessor'

/** A1-style column letter for a 0-based index (0 → A, 25 → Z, 26 → AA). @internal */
function columnLetter(index: number): string {
	let letters = ''

	for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) {
		letters = String.fromCharCode(65 + (n % 26)) + letters
	}

	return letters
}

/** The index of each cell format in the `cellXfs` of {@link STYLES}. */
const FORMAT = { general: 0, header: 1, date: 2, dateTime: 3 }

/** The longest text that each date format shows. It gives the width of a date cell. */
const LONGEST_DATE = 'Dec 30, 2026'
const LONGEST_DATE_TIME = 'Dec 30, 2026 12:30 PM'

/** Day 0 of the day count of a workbook, for a day from March 1900. */
const DAY_ZERO = Date.UTC(1899, 11, 30)

/**
 * The day counts that a date cell can hold: from March 1, 1900 through December
 * 31, 9999. Excel counts a February 29 in 1900, so an earlier day in 1900 shows
 * as the day after it. A day before December 30, 1899 shows as an error.
 */
const FIRST_DAY = 61
const LAST_DAY = 2_958_465

/** What a worksheet cell holds: a number in a format, or `null` and the text. */
type SheetValue = {
	number: number | null
	format: number
	/** The text that the cell shows, or for a date, a text of the greatest length. */
	text: string
}

/**
 * The day count of a date, with the time of day as a fraction, or `null` for any
 * other value. A `Date`, an ISO date, and an ISO date with a time are dates, as
 * a paste reads them. A cell has no time zone, so it holds the local wall time,
 * which a `Date` in the grid shows with no `timeZone`.
 */
function dayCount(value: unknown): number | null {
	// A date with no time is a day of the calendar. Its local midnight does not
	// exist where the clock moves forward at midnight, so its time is not read.
	const day = typeof value === 'string' ? readIsoDay(value) : null

	if (day) return (toUtcDay(day).getTime() - DAY_ZERO) / DAY

	const date = typeof value === 'string' ? readDate(value) : value

	if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null

	const wall = utcWallDate({
		year: date.getFullYear(),
		month: date.getMonth() + 1,
		day: date.getDate(),
		hour: date.getHours(),
		minute: date.getMinutes(),
		second: date.getSeconds(),
		millisecond: date.getMilliseconds(),
	})

	return (wall.getTime() - DAY_ZERO) / DAY
}

/**
 * Reads a cell value for the worksheet. A finite number stays a number, so
 * Excel can aggregate it. A date becomes a date cell, so Excel can sort and
 * filter it. A date at midnight shows no time. Everything else becomes text,
 * through the shared {@link cellText} stringification the other export types use.
 */
function sheetValue(value: unknown): SheetValue {
	if (typeof value === 'number' && Number.isFinite(value)) {
		return { number: value, format: FORMAT.general, text: String(value) }
	}

	const days = dayCount(value)

	if (days === null || days < FIRST_DAY || days >= LAST_DAY + 1) {
		return { number: null, format: FORMAT.general, text: cellText(value) }
	}

	return Number.isInteger(days)
		? { number: days, format: FORMAT.date, text: LONGEST_DATE }
		: { number: days, format: FORMAT.dateTime, text: LONGEST_DATE_TIME }
}

/** The most characters that Excel takes in one cell, in UTF-16 code units. */
const MAX_TEXT = 32_767

/**
 * `text` within {@link MAX_TEXT}. A longer text is cut and ends in an ellipsis,
 * so the reader sees that a part is missing. The cut keeps no half of a
 * surrogate pair.
 */
function cutText(text: string): string {
	if (text.length <= MAX_TEXT) return text

	const end = MAX_TEXT - 1

	return `${text.slice(0, isHighSurrogate(text.charCodeAt(end - 1)) ? end - 1 : end)}…`
}

/** One worksheet cell. Text is an inline string, and an empty text gives an empty cell. */
function sheetCell(reference: string, { number, format, text }: SheetValue): string {
	const open =
		format === FORMAT.general ? `<c r="${reference}"` : `<c r="${reference}" s="${format}"`

	if (number !== null) return `${open}><v>${number}</v></c>`

	if (text === '') return `${open}/>`

	return `${open} t="inlineStr"><is><t xml:space="preserve">${escapeSheetText(cutText(text))}</t></is></c>`
}

/**
 * The underscore that can start an OOXML escape, such as `_x0041_`. The
 * underscore at the end of the escape is not part of the match. It can start the
 * next escape, or come from the escape of a forbidden character.
 */
const OOXML_ESCAPE_START = /_(?=x[0-9A-Fa-f]{4})/g

/**
 * Escapes cell text for a worksheet. A code point that XML forbids (see
 * `isForbidden`) makes the sheet invalid XML, so it becomes the OOXML escape
 * `_xHHHH_`, which Excel reads back as the character. Text that already starts
 * as such an escape keeps its underscore as `_x005F_`, so Excel does not
 * decode it.
 *
 * @internal
 */
function escapeSheetText(text: string): string {
	return escapeXml(encodeForbidden(text.replace(OOXML_ESCAPE_START, '_x005F_')))
}

function isHighSurrogate(code: number): boolean {
	return code >= 0xd800 && code <= 0xdbff
}

function isLowSurrogate(code: number): boolean {
	return code >= 0xdc00 && code <= 0xdfff
}

/**
 * Whether the code unit at `index` is one that XML 1.0 forbids in text: a C0
 * control other than tab, line feed, and carriage return, a lone surrogate, or
 * U+FFFE or U+FFFF.
 */
function isForbidden(text: string, index: number): boolean {
	const code = text.charCodeAt(index)

	if (code < 0x20) return code !== 0x09 && code !== 0x0a && code !== 0x0d

	if (code === 0xfffe || code === 0xffff) return true

	// A high surrogate needs a low one after it, and a low one a high one before.
	if (isHighSurrogate(code)) return !isLowSurrogate(text.charCodeAt(index + 1))

	if (isLowSurrogate(code)) return !isHighSurrogate(text.charCodeAt(index - 1))

	return false
}

/** `text` with each forbidden code unit (see {@link isForbidden}) as `_xHHHH_`. */
function encodeForbidden(text: string): string {
	let out = ''

	let from = 0

	for (let index = 0; index < text.length; index++) {
		if (!isForbidden(text, index)) continue

		const hex = text.charCodeAt(index).toString(16).toUpperCase().padStart(4, '0')

		out += `${text.slice(from, index)}_x${hex}_`

		from = index + 1
	}

	return from === 0 ? text : out + text.slice(from)
}

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

const WORKBOOK = `${XML_DECLARATION}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`

const WORKBOOK_RELS = `${XML_DECLARATION}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`

const ROOT_RELS = `${XML_DECLARATION}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`

const CONTENT_TYPES = `${XML_DECLARATION}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`

/**
 * The cell formats, in the order of {@link FORMAT}. The first font, the first
 * two fills, and the first border are the defaults that Excel reads by position.
 */
const STYLES = `${XML_DECLARATION}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="mmm d, yyyy"/><numFmt numFmtId="165" formatCode="mmm d, yyyy h:mm AM/PM"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

/** Freezes the header row, so it stays in view while the rows scroll. */
const SHEET_VIEWS =
	'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'

/** The parts of a workbook that do not change with the data, by path in the zip. */
const FIXED_PARTS: [string, string][] = [
	['[Content_Types].xml', CONTENT_TYPES],
	['_rels/.rels', ROOT_RELS],
	['xl/workbook.xml', WORKBOOK],
	['xl/_rels/workbook.xml.rels', WORKBOOK_RELS],
	['xl/styles.xml', STYLES],
]

/** The widest that the export makes a column, in characters. A longer text is cut off at the next cell. */
const MAX_WIDTH = 60

/** The room that a column adds to its longest text, in characters: the cell padding and the wider bold label. */
const WIDTH_ROOM = 2

/**
 * The length of worksheet XML, in UTF-16 code units, that the writer
 * compresses in one step. In Chromium, one step of this length takes less
 * than the 50 ms of a long task, so a caller that yields between steps keeps
 * the page responsive.
 */
const STEP_LENGTH = 1 << 19

/** The number of cells that the writer measures in one step, for the reason of {@link STEP_LENGTH}. */
const STEP_CELLS = 1 << 15

type ExportFields<T> = ReturnType<typeof exportFields<T>>

/**
 * Measures the columns, and gives their `<cols>` element. Each column is as wide
 * as its label or its longest value, up to {@link MAX_WIDTH}. The element comes
 * before the rows in the worksheet, so the generator reads each row first, and
 * yields after each {@link STEP_CELLS}. A grid with no data column has no
 * element, because an empty one is not valid.
 */
function* measureColumns<T>(
	fields: ExportFields<T>,
	rows: readonly T[],
): Generator<undefined, string, undefined> {
	if (fields.length === 0) return ''

	const lengths = fields.map((field) => field.label.length)

	let measured = 0

	for (const row of rows) {
		for (const [column, field] of fields.entries()) {
			const { text } = sheetValue(field.accessor(row))

			lengths[column] = Math.max(lengths[column] as number, text.length)
		}

		measured += fields.length

		if (measured < STEP_CELLS) continue

		measured = 0

		yield
	}

	const cols = lengths.map((length, column) => {
		const width = Math.min(length + WIDTH_ROOM, MAX_WIDTH)

		return `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`
	})

	return `<cols>${cols.join('')}</cols>`
}

/**
 * Writes a workbook in steps. It measures the columns first. Then it compresses
 * the worksheet XML as it is made, one {@link STEP_LENGTH} at a time, and yields
 * after each step. It returns the zipped workbook bytes.
 */
function* writeXlsx<T>(
	columns: GridColumn<T>[],
	rows: readonly T[],
): Generator<undefined, Uint8Array, undefined> {
	const fields = exportFields(columns)

	const chunks: Uint8Array[] = []

	const zip = new Zip((error, chunk) => {
		if (error) throw error

		chunks.push(chunk)
	})

	for (const [path, xml] of FIXED_PARTS) {
		const part = new ZipDeflate(path)

		zip.add(part)

		part.push(strToU8(xml), true)
	}

	const sheet = new ZipDeflate('xl/worksheets/sheet1.xml')

	zip.add(sheet)

	const headerCells = fields
		.map(({ label }, column) =>
			sheetCell(`${columnLetter(column)}1`, { number: null, format: FORMAT.header, text: label }),
		)
		.join('')

	const cols = yield* measureColumns(fields, rows)

	let xml = `${XML_DECLARATION}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${SHEET_VIEWS}${cols}<sheetData><row r="1">${headerCells}</row>`

	for (const [index, row] of rows.entries()) {
		const reference = index + 2

		const cells = fields
			.map((field, column) =>
				sheetCell(`${columnLetter(column)}${reference}`, sheetValue(field.accessor(row))),
			)
			.join('')

		xml += `<row r="${reference}">${cells}</row>`

		if (xml.length < STEP_LENGTH) continue

		sheet.push(strToU8(xml))

		xml = ''

		yield
	}

	sheet.push(strToU8(`${xml}</sheetData></worksheet>`), true)

	zip.end()

	const workbook = new Uint8Array(chunks.reduce((length, chunk) => length + chunk.length, 0))

	let offset = 0

	for (const chunk of chunks) {
		workbook.set(chunk, offset)

		offset += chunk.length
	}

	flagDataDescriptors(workbook)

	return workbook
}

/**
 * Sets the data-descriptor flag (bit 3) of each entry in the central directory
 * of a zip that `Zip` wrote. `Zip` writes the sizes of a part after its data, and
 * sets the flag in the local header of the part only. The ZIP format wants the
 * same flags in both places, and LibreOffice refuses a file where they differ.
 */
function flagDataDescriptors(zip: Uint8Array): void {
	const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength)

	// The end record is the last 22 bytes, because the zip has no comment. It
	// gives the number of entries at 10, and the offset of the first one at 16.
	const end = zip.byteLength - 22

	const entries = view.getUint16(end + 10, true)

	let entry = view.getUint32(end + 16, true)

	for (let index = 0; index < entries; index++) {
		view.setUint16(entry + 8, view.getUint16(entry + 8, true) | 0x8, true)

		// An entry is 46 bytes, then its name, its extra field, and its comment.
		entry +=
			46 +
			view.getUint16(entry + 28, true) +
			view.getUint16(entry + 30, true) +
			view.getUint16(entry + 32, true)
	}
}

/**
 * Serializes rows to a real `.xlsx` workbook, a zip of minimal OOXML parts,
 * over many tasks. One worksheet holds a bold, frozen header row of column
 * labels and one row per datum, in columns that {@link measureColumns} sizes.
 * Numbers and dates become native cells, everything else inline strings. The columns
 * and cell values come from the same export accessors that CSV and print read,
 * so every export type emits the same data. Those two write a date as text.
 *
 * Between two steps of the writer, it gives the main thread back to the
 * browser, so a large grid does not freeze the page while it compresses. It
 * does not use a worker, because a strict `worker-src` policy can block one.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export async function rowsToXlsxInSteps<T>(
	columns: GridColumn<T>[],
	rows: readonly T[],
): Promise<Uint8Array> {
	const writer = writeXlsx(columns, rows)

	for (;;) {
		const step = writer.next()

		if (step.done) return step.value

		await nextTask()
	}
}

/**
 * Resolves in a new task. A message to a channel does this without the 4 ms
 * delay that the browser adds to a nested `setTimeout`.
 */
function nextTask(): Promise<void> {
	return new Promise((resolve) => {
		const channel = new MessageChannel()

		channel.port1.onmessage = () => {
			channel.port1.close()

			resolve()
		}

		channel.port2.postMessage(null)
	})
}

/**
 * Triggers a client-side download of a real `.xlsx` workbook.
 *
 * @param filename - Suggested download name (e.g. `grid.xlsx`).
 * @param workbook - The zipped workbook bytes, as produced by {@link rowsToXlsxInSteps}.
 * @internal
 */
export function downloadExcel(filename: string, workbook: Uint8Array): void {
	downloadBlob(
		new Blob([workbook as BlobPart], {
			type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		}),
		filename,
	)
}
