import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { cellText } from '../../modules/grid/engine/grid-export/accessor'
import { rowsToCsv } from '../../modules/grid/engine/grid-export/csv'
import { downloadExcel, rowsToXlsxInSteps } from '../../modules/grid/engine/grid-export/excel'
import { rowsToHtmlTable } from '../../modules/grid/engine/grid-export/html-table'
import { printRows, rowsToPrintHtml } from '../../modules/grid/engine/grid-export/print'
import { captureAppended } from '../helpers/capture-appended'
import { captureDownload } from '../helpers/capture-download'
import { tick } from '../helpers/frames'

type Row = { id: number; name: string; role: string }

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
]

const rows: Row[] = [
	{ id: 1, name: 'Alice', role: 'Developer' },
	{ id: 2, name: 'Bob & Co', role: 'Designer' },
]

/** The XML of the one sheet of a workbook. */
const sheetXml = (workbook: Uint8Array) =>
	strFromU8(unzipSync(workbook)['xl/worksheets/sheet1.xml'] as Uint8Array)

describe('rowsToHtmlTable', () => {
	it('renders a header row of labels and one row per datum', () => {
		expect(rowsToHtmlTable(columns, rows)).toBe(
			'<table><thead><tr><th>Name</th><th>Role</th></tr></thead><tbody>' +
				'<tr><td>Alice</td><td>Developer</td></tr>' +
				'<tr><td>Bob &amp; Co</td><td>Designer</td></tr>' +
				'</tbody></table>',
		)
	})

	it('escapes HTML-significant characters in cell text', () => {
		type Item = { id: number; label: string }

		const itemColumns: GridColumn<Item>[] = [
			{ id: 'label', title: 'Label', cell: (row) => row.label, value: (row) => row.label },
		]

		expect(rowsToHtmlTable(itemColumns, [{ id: 1, label: '<b>bold</b>' }])).toContain(
			'&lt;b&gt;bold&lt;/b&gt;',
		)
	})

	it('emits the header alone for an empty row set', () => {
		expect(rowsToHtmlTable(columns, [])).toBe(
			'<table><thead><tr><th>Name</th><th>Role</th></tr></thead><tbody></tbody></table>',
		)
	})
})

describe('rowsToXlsxInSteps, the workbook', () => {
	it('zips the OOXML parts a workbook needs', async () => {
		const parts = Object.keys(unzipSync(await rowsToXlsxInSteps(columns, rows)))

		expect(parts).toEqual(
			expect.arrayContaining([
				'[Content_Types].xml',
				'_rels/.rels',
				'xl/workbook.xml',
				'xl/_rels/workbook.xml.rels',
				'xl/worksheets/sheet1.xml',
				'xl/styles.xml',
			]),
		)
	})

	it('gives each part the same zip flags in its local header and in the directory', async () => {
		const workbook = await rowsToXlsxInSteps(columns, rows)

		const view = new DataView(workbook.buffer, workbook.byteOffset, workbook.byteLength)

		/** The offset of each record that starts with a signature. */
		const offsets = (signature: number) =>
			Array.from({ length: view.byteLength - 3 }, (_, offset) => offset).filter(
				(offset) => view.getUint32(offset, true) === signature,
			)

		const local = offsets(0x04034b50).map((offset) => view.getUint16(offset + 6, true))

		const directory = offsets(0x02014b50).map((offset) => view.getUint16(offset + 8, true))

		expect(local).toHaveLength(Object.keys(unzipSync(workbook)).length)

		expect(directory).toEqual(local)
	})

	it('emits a header row of labels and one escaped inline-string row per datum', async () => {
		const sheet = sheetXml(await rowsToXlsxInSteps(columns, rows))

		expect(sheet).toContain(
			'<row r="1"><c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Name</t></is></c>',
		)

		expect(sheet).toContain('<t xml:space="preserve">Alice</t>')

		// XML-significant characters in cell text are escaped.
		expect(sheet).toContain('<t xml:space="preserve">Bob &amp; Co</t>')
	})

	it('encodes the characters that XML forbids, so the sheet stays valid XML', async () => {
		type Item = { id: number; label: string }

		const itemColumns: GridColumn<Item>[] = [
			{ id: 'label', title: 'Label', cell: (row) => row.label, value: (row) => row.label },
		]

		const labels = [
			'a\u0001b',
			'_x0041_x0042_',
			'_x0041\u0001',
			'_x0041_',
			'lone \uD800 half',
			'pair \u{1F600}',
			'tab\tkept',
		]

		const sheet = sheetXml(
			await rowsToXlsxInSteps(
				itemColumns,
				labels.map((label, id) => ({ id, label })),
			),
		)

		const parsed = new DOMParser().parseFromString(sheet, 'application/xml')

		expect(parsed.getElementsByTagName('parsererror')).toHaveLength(0)

		expect(sheet).toContain('<t xml:space="preserve">a_x0001_b</t>')

		// Text that reads as an escape keeps its underscore, so Excel shows it as typed.
		expect(sheet).toContain('<t xml:space="preserve">_x005F_x0041_</t>')

		// Two escapes can share one underscore, and an escape of the writer can end one.
		expect(sheet).toContain('<t xml:space="preserve">_x005F_x0041_x005F_x0042_</t>')

		expect(sheet).toContain('<t xml:space="preserve">_x005F_x0041_x0001_</t>')

		expect(sheet).toContain('<t xml:space="preserve">lone _xD800_ half</t>')

		expect(sheet).toContain('<t xml:space="preserve">pair \u{1F600}</t>')

		expect(sheet).toContain('<t xml:space="preserve">tab\tkept</t>')
	})

	it('cuts a text over the limit of an Excel cell, and marks the cut with an ellipsis', async () => {
		type Item = { id: number; label: string }

		const itemColumns: GridColumn<Item>[] = [
			{ id: 'label', title: 'Label', cell: (row) => row.label, value: (row) => row.label },
		]

		const full = 'x'.repeat(32_767)

		const labels = [
			full,
			`${full}x`,
			// The cut falls between the halves of the pair, so the pair goes.
			`${'x'.repeat(32_765)}\u{1F600}${full}`,
			// An escape is longer in the XML than in the cell, and the limit counts the cell.
			'&'.repeat(32_767),
		]

		const sheet = sheetXml(
			await rowsToXlsxInSteps(
				itemColumns,
				labels.map((label, id) => ({ id, label })),
			),
		)

		const texts = [
			...new DOMParser().parseFromString(sheet, 'application/xml').getElementsByTagName('t'),
		].map((text) => text.textContent)

		// Compared as booleans, so a failure does not print the texts.
		expect(texts[1] === full).toBe(true)

		expect(texts[2] === `${'x'.repeat(32_766)}…`).toBe(true)

		expect(texts[3] === `${'x'.repeat(32_765)}…`).toBe(true)

		expect(texts[4] === '&'.repeat(32_767)).toBe(true)
	})

	it('serializes finite numbers as native numeric cells', async () => {
		type Item = { id: number; count: number }

		const itemColumns: GridColumn<Item>[] = [
			{ id: 'count', title: 'Count', cell: (row) => row.count, value: (row) => row.count },
		]

		const sheet = sheetXml(
			await rowsToXlsxInSteps(itemColumns, [
				{ id: 1, count: 42 },
				{ id: 2, count: 0 },
			]),
		)

		expect(sheet).toContain('<c r="A2"><v>42</v></c>')

		expect(sheet).toContain('<c r="A3"><v>0</v></c>')
	})
})

describe('rowsToXlsxInSteps, the format', () => {
	type Item = { value: unknown }

	const valueColumns: GridColumn<Item>[] = [
		{ id: 'value', title: 'Value', cell: () => null, value: (row) => row.value },
	]

	const valueSheet = async (...values: unknown[]) =>
		sheetXml(
			await rowsToXlsxInSteps(
				valueColumns,
				values.map((value) => ({ value })),
			),
		)

	it.each([
		['an ISO date', '2026-12-18', '<c r="A2" s="2"><v>46374</v></c>'],
		['a Date at midnight', new Date(2026, 11, 18), '<c r="A2" s="2"><v>46374</v></c>'],
		['an ISO date with a time', '2026-12-18T18:00:00Z', '<c r="A2" s="3"><v>46374.75</v></c>'],
		['a Date with a time', new Date(2026, 11, 18, 6), '<c r="A2" s="3"><v>46374.25</v></c>'],
		['the first day that Excel counts', '1900-03-01', '<c r="A2" s="2"><v>61</v></c>'],
		['the last day that Excel counts', '9999-12-31', '<c r="A2" s="2"><v>2958465</v></c>'],
		['a time on the last day', '9999-12-31T12:00:00Z', '<c r="A2" s="3"><v>2958465.5</v></c>'],
	])('writes %s as a date cell', async (_name, value, cell) => {
		expect(await valueSheet(value)).toContain(cell)
	})

	it.each([
		['a day before the count of Excel', '1900-02-28'],
		['a day after the count of Excel', '+010000-01-01T00:00:00Z'],
		['a day that is not in the calendar', '2026-02-30'],
		['a text that holds a date', 'Due 2026-12-18'],
		['a year and a month', '2026-12'],
		['a number in a text', '46374'],
	])('keeps %s as text', async (_name, value) => {
		expect(await valueSheet(value)).toContain(
			`<c r="A2" t="inlineStr"><is><t xml:space="preserve">${value}</t></is></c>`,
		)
	})

	it('writes an invalid Date as an empty cell', async () => {
		expect(await valueSheet(new Date(Number.NaN))).toContain('<c r="A2"/>')
	})

	it('keeps a label that reads as a date as a text header', async () => {
		const sheet = sheetXml(
			await rowsToXlsxInSteps([{ id: 'day', title: '2026-12-18', cell: () => null }], []),
		)

		expect(sheet).toContain('<c r="A1" s="1" t="inlineStr">')
	})

	it('gives the header a bold font, and each date format its pattern', async () => {
		const parts = unzipSync(await rowsToXlsxInSteps(columns, rows))

		const styles = new DOMParser().parseFromString(
			strFromU8(parts['xl/styles.xml'] as Uint8Array),
			'application/xml',
		)

		const formats = [...styles.querySelectorAll('cellXfs > xf')]

		const fonts = [...styles.querySelectorAll('fonts > font')]

		const isBold = formats.map((format) =>
			Boolean(fonts[Number(format.getAttribute('fontId'))]?.querySelector('b')),
		)

		expect(isBold).toEqual([false, true, false, false])

		const patterns = formats.map((format) =>
			styles
				.querySelector(`numFmt[numFmtId="${format.getAttribute('numFmtId')}"]`)
				?.getAttribute('formatCode'),
		)

		expect(patterns).toEqual([undefined, undefined, 'mmm d, yyyy', 'mmm d, yyyy h:mm AM/PM'])
	})

	it('links the style sheet to the workbook, and gives its content type', async () => {
		const parts = unzipSync(await rowsToXlsxInSteps(columns, rows))

		const element = (path: string, selector: string) =>
			new DOMParser()
				.parseFromString(strFromU8(parts[path] as Uint8Array), 'application/xml')
				.querySelector(selector)

		expect(element('xl/_rels/workbook.xml.rels', '[Type$="/styles"]')?.getAttribute('Target')).toBe(
			'styles.xml',
		)

		expect(
			element('[Content_Types].xml', '[PartName="/xl/styles.xml"]')?.getAttribute('ContentType'),
		).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml')

		// The frozen pane names workbook view 0, so the workbook has one.
		expect(element('xl/workbook.xml', 'bookViews > workbookView')).not.toBeNull()
	})

	it('freezes the header row', async () => {
		expect(await valueSheet('a')).toContain(
			'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>',
		)
	})

	it.each([
		['its label', ['a'], 7],
		['its longest value', ['a', 'maria.lopez@example.com', 'b'], 25],
		['a number', [123456789], 11],
		['a date', ['2026-12-18'], 14],
		['a date with a time', ['2026-12-18T18:00:00Z'], 23],
		['the limit, for a long text', ['x'.repeat(500)], 60],
	])('makes a column as wide as %s', async (_name, values, width) => {
		expect(await valueSheet(...values)).toContain(
			`<cols><col min="1" max="1" width="${width}" customWidth="1"/></cols><sheetData>`,
		)
	})

	it('writes no columns element for a grid with no data column', async () => {
		expect(sheetXml(await rowsToXlsxInSteps([], rows))).not.toContain('<cols>')
	})
})

describe('rowsToXlsxInSteps', () => {
	// Enough rows that the worksheet XML spans more than one step of the writer.
	const many: Row[] = Array.from({ length: 30_000 }, (_, id) => ({
		id,
		name: `Name ${id}`,
		role: `Role ${id}`,
	}))

	it('gives the main thread back between steps', async () => {
		const post = vi.spyOn(MessagePort.prototype, 'postMessage')

		// Fewer cells than one step of the measure, so only the writer can yield.
		await rowsToXlsxInSteps(columns, many.slice(0, 12_000))

		expect(post).toHaveBeenCalled()
	})

	it('gives the main thread back while it measures the columns', async () => {
		const post = vi.spyOn(MessagePort.prototype, 'postMessage')

		// Empty cells make less worksheet XML than one step of the writer.
		const sparse: GridColumn<number>[] = Array.from({ length: 20 }, (_, id) => ({
			id,
			title: '',
			cell: () => null,
			value: () => null,
		}))

		await rowsToXlsxInSteps(
			sparse,
			Array.from({ length: 1700 }, (_, index) => index),
		)

		expect(post).toHaveBeenCalled()
	})

	it('writes every row, in order', async () => {
		const sheet = sheetXml(await rowsToXlsxInSteps(columns, many))

		expect(sheet.match(/<row /g)).toHaveLength(many.length + 1)

		expect(sheet).toContain(
			'<row r="30001"><c r="A30001" t="inlineStr"><is><t xml:space="preserve">Name 29999</t>',
		)

		expect(sheet.endsWith('</row></sheetData></worksheet>')).toBe(true)
	})
})

describe('cellText', () => {
	type Item = { id: number; when: unknown }

	const itemColumns: GridColumn<Item>[] = [
		{ id: 'when', title: 'When', cell: () => null, value: (row) => row.when },
	]

	const date = new Date(Date.UTC(2026, 8, 29, 14, 30))

	it('writes a date as ISO 8601, and an invalid date as empty', () => {
		expect(cellText(date)).toBe('2026-09-29T14:30:00.000Z')

		expect(cellText(new Date(Number.NaN))).toBe('')
	})

	it('writes a plain object or an array as JSON', () => {
		expect(cellText({ a: 1, b: 'x' })).toBe('{"a":1,"b":"x"}')

		expect(cellText([1, 'two'])).toBe('[1,"two"]')
	})

	it('keeps String() for other values, and nullish as empty', () => {
		expect(cellText(42)).toBe('42')

		expect(cellText(true)).toBe('true')

		expect(cellText(null)).toBe('')

		expect(cellText(undefined)).toBe('')
	})

	it('gives the same text to CSV, HTML, and XLSX, except a date', async () => {
		const items = [
			{ id: 1, when: date },
			{ id: 2, when: { a: 1 } },
		]

		expect(rowsToCsv(itemColumns, items)).toBe('When\r\n2026-09-29T14:30:00.000Z\r\n"{""a"":1}"')

		expect(rowsToHtmlTable(itemColumns, items)).toContain(
			'<td>2026-09-29T14:30:00.000Z</td></tr><tr><td>{"a":1}</td>',
		)

		const sheet = sheetXml(await rowsToXlsxInSteps(itemColumns, items))

		// A date is a date cell in Excel, and text in the other two.
		expect(sheet).not.toContain('2026-09-29T14:30:00.000Z')

		expect(sheet).toContain('<t xml:space="preserve">{&quot;a&quot;:1}</t>')
	})
})

describe('downloadExcel', () => {
	it('wraps the workbook in an xlsx-typed blob and clicks an object-URL anchor', async () => {
		const download = captureDownload()

		downloadExcel('grid.xlsx', await rowsToXlsxInSteps(columns, rows))

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		const blob = download.blob()

		expect(blob.type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')

		expect(download.click).toHaveBeenCalledTimes(1)

		// The object URL is revoked on the next macrotask (not synchronously, which
		// can abort the download), so flush timers before asserting.
		expect(download.revokeObjectURL).not.toHaveBeenCalled()

		await tick()

		expect(download.revokeObjectURL).toHaveBeenCalledWith('blob:mock')
	})
})

describe('rowsToPrintHtml', async () => {
	it('wraps the HTML table in a printable document', () => {
		const html = rowsToPrintHtml(columns, rows, false)

		expect(html).toContain('<!doctype html>')

		expect(html).toContain(rowsToHtmlTable(columns, rows))
	})
})

describe('printRows', () => {
	it('appends a hidden iframe carrying the printable document as srcdoc', () => {
		const iframe = captureAppended(() => printRows(columns, rows, false), 'iframe')

		expect(iframe.srcdoc).toBe(rowsToPrintHtml(columns, rows, false))
	})

	// The frame lifecycle itself is `printInHiddenFrame`'s, and `print-frame.test.ts`
	// drives it. What is the grid's own is the pair below: `srcdoc` above, and no
	// `onFail` here. The remaining arm of that gate (a blocked `print()`
	// propagating rather than being swallowed) is not assertable in jsdom, which
	// turns a throwing listener into an unhandled error the runner fails on.
	it('wires no new-tab fallback, but the frame is still reclaimed', () => {
		const open = vi.spyOn(window, 'open').mockImplementation(() => null)

		const iframe = captureAppended(() => printRows(columns, rows, false), 'iframe')

		iframe.dispatchEvent(new Event('error'))

		expect(open).not.toHaveBeenCalled()

		expect(iframe.parentNode).toBeNull()
	})
})
