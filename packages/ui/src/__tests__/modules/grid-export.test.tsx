import '../setup/grid-modules'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import type { GridColumn } from '../../modules/grid'
import { Grid, useGridExportActions } from '../../modules/grid'
import { rowsToCsv } from '../../modules/grid/engine/grid-export/csv'
// The first Excel export loads the workbook serializer and its zip library.
// Load them at collection so the download wait only times the export.
import '../../modules/grid/engine/grid-export/excel'
import { resolveExportActions } from '../../modules/grid/engine/grid-export/resolve'
import type { GridExportRows, GridExportable } from '../../modules/grid/engine/grid-export/types'
import { intlEn } from '../../primitives/intl/intl-catalog'
import { downloadCsv } from '../../utilities/export-output'
import {
	deferred,
	expectAnnouncement,
	fireEvent,
	renderUI,
	screen,
	tick,
	waitFor,
	within,
} from '../helpers'
import { captureAppended } from '../helpers/capture-appended'
import { captureDownload } from '../helpers/capture-download'

describe('rowsToCsv', () => {
	type Row = { id: number; name: string; role: string }

	const rows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer' },
		{ id: 2, name: 'Bob', role: 'Designer' },
	]

	it('emits a header row of labels and one row per datum', () => {
		const columns: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
			{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
		]

		expect(rowsToCsv(columns, rows)).toBe('Name,Role\r\nAlice,Developer\r\nBob,Designer')
	})

	it('reads the value accessor, falling back to the row field by id', () => {
		// `role` has no value accessor: it falls back to row.role.
		const columns: GridColumn<Row>[] = [
			{
				id: 'name',
				title: 'Name',
				cell: (row) => row.name,
				value: (row) => row.name.toUpperCase(),
			},
			{ id: 'role', title: 'Role', cell: (row) => row.role },
		]

		expect(rowsToCsv(columns, [rows[0] as Row])).toBe('Name,Role\r\nALICE,Developer')
	})

	it('quotes fields carrying a comma, quote, or newline (RFC 4180)', () => {
		type Item = { id: number; label: string }

		const columns: GridColumn<Item>[] = [
			{ id: 'label', title: 'La,bel', cell: (row) => row.label, value: (row) => row.label },
		]

		const items: Item[] = [
			{ id: 1, label: 'a,b' },
			{ id: 2, label: 'quote " here' },
			{ id: 3, label: 'line\nbreak' },
		]

		expect(rowsToCsv(columns, items)).toBe('"La,bel"\r\n"a,b"\r\n"quote "" here"\r\n"line\nbreak"')
	})

	it('neutralizes formula-injection leads while preserving signed numbers', () => {
		type Item = { id: number; label: string }

		const columns: GridColumn<Item>[] = [
			{ id: 'label', title: 'Label', cell: (row) => row.label, value: (row) => row.label },
		]

		const items: Item[] = [
			{ id: 1, label: '=HYPERLINK("http://evil")' },
			{ id: 2, label: '@handle' },
			{ id: 3, label: '-2+3+cmd|calc' },
			{ id: 4, label: '-5' },
			{ id: 5, label: '+1.5e3' },
			{ id: 6, label: '\tcmd' },
			{ id: 7, label: '\rcmd' },
		]

		// Formula leads (`=`, `@`, a tab, a carriage return, and a signed
		// non-number) are prefixed with a quote (the `=` and carriage return fields
		// also get RFC-quoted) while the genuine negative and positive numbers pass
		// through untouched.
		expect(rowsToCsv(columns, items)).toBe(
			'Label\r\n"\'=HYPERLINK(""http://evil"")"\r\n\'@handle\r\n\'-2+3+cmd|calc\r\n-5\r\n+1.5e3\r\n\'\tcmd\r\n"\'\rcmd"',
		)
	})

	it('skips non-data columns (selection, actions) and blanks missing values', () => {
		const columns: GridColumn<Row>[] = [
			{ id: 'select', selectable: true },
			{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
			// No value, no matching field on the row: exports an empty field.
			{ id: 'missing', title: 'Missing', cell: () => null },
		]

		expect(rowsToCsv(columns, [rows[0] as Row])).toBe('Name,Missing\r\nAlice,')
	})

	it('emits the header alone for an empty row set', () => {
		const columns: GridColumn<Row>[] = [
			{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		]

		expect(rowsToCsv(columns, [])).toBe('Name')
	})
})

describe('resolveExportActions', () => {
	type Item = { id: number }

	const context = { columns: [], rows: [] as Item[] }

	it('gives one action for each type, the last entry winning at the place of the first', () => {
		const onExport = vi.fn()

		const actions = resolveExportActions<Item>(
			intlEn,
			['csv', 'print', { csv: { onExport } }],
			() => context,
		)

		expect(actions.map((action) => action.type)).toEqual(['csv', 'print'])

		actions[0]?.run()

		expect(onExport).toHaveBeenCalledTimes(1)
	})

	it('names no built-in exporter for a key of every object', () => {
		const _warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		expect(resolveExportActions<Item>(intlEn, ['constructor' as 'csv'], () => context)).toEqual([])
	})

	it('rejects an async export whose exporter throws, and logs no fetch failure', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		const boom = new Error('exporter broke')

		const [action] = resolveExportActions<Item>(
			intlEn,
			[
				{
					csv: {
						onExport: () => {
							throw boom
						},
					},
				},
			],
			() => Promise.resolve(context),
		)

		await expect(action?.run()).rejects.toBe(boom)

		expect(error).not.toHaveBeenCalled()
	})
})

describe('downloadCsv', () => {
	it('wraps the CSV in a BOM-led blob and clicks an object-URL anchor', async () => {
		const download = captureDownload()

		downloadCsv('grid.csv', 'A,B\r\n1,2')

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		const blob = download.blob()

		expect(blob.type).toBe('text/csv;charset=utf-8')

		// The bytes lead with the UTF-8 BOM (EF BB BF) so spreadsheet apps detect
		// the encoding; `Blob.text()` decodes and strips that BOM, leaving the CSV.
		const bytes = new Uint8Array(await blob.arrayBuffer())

		expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])

		expect(await blob.text()).toBe('A,B\r\n1,2')

		expect(download.click).toHaveBeenCalledTimes(1)

		// The object URL is revoked on the next macrotask (not synchronously, which
		// can abort the download), so flush timers before asserting.
		expect(download.revokeObjectURL).not.toHaveBeenCalled()

		await tick()

		expect(download.revokeObjectURL).toHaveBeenCalledWith('blob:mock')
	})
})

/** Downloads a CSV through the toolbar and returns its text. */
const exportCsv = async (ui: Parameters<typeof renderUI>[0]): Promise<string> => {
	const download = captureDownload()

	renderUI(ui)

	fireEvent.click(screen.getByRole('button', { name: 'Export' }))

	fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

	const blob = download.blob()

	return blob.text()
}

describe('Grid export', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer' },
		{ id: 2, name: 'Bob', role: 'Designer' },
	]

	const getKey = (row: Row) => row.id

	const rightClickHeader = (name: string) => {
		const node = screen
			.getAllByRole('columnheader')
			.find((element) => element.textContent?.includes(name))

		if (!node) throw new Error(`no header containing "${name}"`)

		fireEvent.contextMenu(node)
	}

	const openExportMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Export' }))

	/** Opens the Export parent inside an open context menu (the toolbar's twin, one level in). */
	const openExportSubmenu = () => fireEvent.click(screen.getByRole('menuitem', { name: 'Export' }))

	it('omits every export item and the toolbar button when exportable is false', () => {
		renderUI(<Grid exportable={false} columns={columns} rows={rows} getKey={getKey} />)

		expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()

		rightClickHeader('Name')

		expect(screen.queryByRole('menuitem', { name: 'Export to CSV' })).toBeNull()
	})

	it('enables CSV and Excel (not print) by default with no exportable prop', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		openExportSubmenu()

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Export to Excel' })).toBeInTheDocument()

		// Print stays opt-in: it opens the print dialog rather than downloading.
		expect(screen.queryByRole('menuitem', { name: 'Print' })).toBeNull()
	})

	it('keeps the toolbar dropdown out until the toolbar surface is opted in', () => {
		renderUI(<Grid exportable={['csv']} columns={columns} rows={rows} getKey={getKey} />)

		// The menus carry export by default; the toolbar button is the opt-in half.
		expect(screen.queryByRole('button', { name: 'Export' })).toBeNull()

		rightClickHeader('Name')

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()
	})

	it('renders the toolbar dropdown alone when the context-menu surface is off', () => {
		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, contextMenu: false }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument()

		rightClickHeader('Name')

		// The header menu still opens its own controls; only export is held back.
		expect(screen.getByRole('menuitem', { name: 'Sort' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Export to CSV' })).toBeNull()
	})

	it('hands a contextMenu builder no export actions once that surface is off', () => {
		const seen: number[] = []

		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, contextMenu: false }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				contextMenu={{
					column: (context, defaults) => {
						seen.push(context.exportActions.length)

						return defaults
					},
				}}
			/>,
		)

		rightClickHeader('Name')

		// The builder sees exactly what its menu offers, so it can't re-place an
		// export the surface switch held back.
		expect(seen).not.toHaveLength(0)

		expect(seen.every((count) => count === 0)).toBe(true)
	})

	it('takes the CSV + Excel default when the config names no types', () => {
		renderUI(<Grid exportable={{ toolbar: true }} columns={columns} rows={rows} getKey={getKey} />)

		openExportMenu()

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Export to Excel' })).toBeInTheDocument()

		// Only the `true` shorthand adds print; a surface switch never does.
		expect(screen.queryByRole('menuitem', { name: 'Print' })).toBeNull()
	})

	it('enables the default CSV + Excel + print set for the boolean shorthand', () => {
		renderUI(<Grid exportable columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		openExportSubmenu()

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Export to Excel' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Print' })).toBeInTheDocument()
	})

	it('lists one item per action in the toolbar Export dropdown', () => {
		renderUI(
			<Grid
				exportable={{ types: ['csv', 'excel', 'print'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		openExportMenu()

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Export to Excel' })).toBeInTheDocument()

		expect(screen.getByRole('menuitem', { name: 'Print' })).toBeInTheDocument()
	})

	it('gives each toolbar Export item the icon of its action, as the right-click menu does', () => {
		renderUI(
			<Grid
				exportable={{ types: ['csv', 'print'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		openExportMenu()

		const csv = screen.getByRole('menuitem', { name: 'Export to CSV' })

		const print = screen.getByRole('menuitem', { name: 'Print' })

		expect(csv.querySelector('svg.lucide-download')).not.toBeNull()

		expect(print.querySelector('svg.lucide-printer')).not.toBeNull()
	})

	it('narrows to an explicit subset of types', () => {
		renderUI(<Grid exportable={['csv']} columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Export to Excel' })).toBeNull()

		expect(screen.queryByRole('menuitem', { name: 'Print' })).toBeNull()
	})

	it('downloads the rows as CSV from the header menu', async () => {
		const download = captureDownload()

		renderUI(<Grid exportable={['csv']} columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		const blob = download.blob()

		const text = await blob.text()

		expect(text).toContain('Name,Role')

		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')

		expect(download.click).toHaveBeenCalledTimes(1)

		expect(download.filename()).toBe('grid.csv')
	})

	it('exports the rows and the columns of the time that the item runs', async () => {
		const download = captureDownload()

		const { rerender } = renderUI(
			<Grid exportable={['csv']} columns={columns} rows={rows} getKey={getKey} />,
		)

		rightClickHeader('Name')

		rerender(
			<Grid
				exportable={['csv']}
				columns={columns.slice(0, 1)}
				rows={[...rows, { id: 3, name: 'Carol', role: 'Manager' }]}
				getKey={getKey}
			/>,
		)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		const text = await download.blob().text()

		expect(text.trim().split(/\r?\n/)).toEqual(['Name', 'Alice', 'Bob', 'Carol'])
	})

	it('downloads the Excel workbook with its default filename and media type', async () => {
		const download = captureDownload()

		renderUI(<Grid exportable={['excel']} columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to Excel' }))

		await waitFor(() => expect(download.createObjectURL).toHaveBeenCalledTimes(1))

		expect(download.blob().type).toBe(
			'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
		)

		expect(download.click).toHaveBeenCalledTimes(1)

		expect(download.filename()).toBe('grid.xlsx')
	})

	it("names each built-in download with its entry's filename", async () => {
		const download = captureDownload()

		renderUI(
			<Grid
				exportable={[{ csv: { filename: 'top-lanes.csv' }, excel: { filename: 'top-lanes.xlsx' } }]}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		openExportSubmenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(download.filename(0)).toBe('top-lanes.csv')

		rightClickHeader('Name')

		openExportSubmenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to Excel' }))

		await waitFor(() => expect(download.click).toHaveBeenCalledTimes(2))

		expect(download.filename(1)).toBe('top-lanes.xlsx')
	})

	it('prints a right-to-left grid from right to left', () => {
		renderUI(
			<div style={{ direction: 'rtl' }}>
				<Grid exportable={['print']} columns={columns} rows={rows} getKey={getKey} />
			</div>,
		)

		rightClickHeader('Name')

		const iframe = captureAppended(
			() => fireEvent.click(screen.getByRole('menuitem', { name: 'Print' })),
			'iframe',
		)

		const page = new DOMParser().parseFromString(iframe.srcdoc, 'text/html')

		expect(page.documentElement.dir).toBe('rtl')

		expect(iframe.srcdoc).toContain('text-align: start')
	})

	it('lets an onExport override write its own file over a filename', () => {
		const download = captureDownload()

		const onExport = vi.fn()

		renderUI(
			<Grid
				exportable={[{ csv: { filename: 'top-lanes.csv', onExport } }]}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(onExport).toHaveBeenCalledTimes(1)

		expect(download.click).not.toHaveBeenCalled()
	})

	it('downloads the rows from the toolbar Export dropdown', async () => {
		const download = captureDownload()

		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		openExportMenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		const blob = download.blob()

		expect(await blob.text()).toContain('Alice,Developer')
	})

	it('shares one tools toolbar with the column-manager button', () => {
		renderUI(
			<Grid
				columnManager={{ toolbar: true }}
				exportable={{ toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		const tools = screen.getByRole('toolbar', { name: 'Table tools' })

		expect(within(tools).getByRole('button', { name: 'Manage columns' })).toBeInTheDocument()

		expect(within(tools).getByRole('button', { name: 'Export' })).toBeInTheDocument()
	})

	it('exports only the selected rows when a selection is active', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([2]) }}
			/>,
		)

		// Only Bob (id 2) is selected: the export keeps the header and drops the
		// unselected Alice.
		expect(text).toContain('Name,Role')

		expect(text).toContain('Bob,Designer')

		expect(text).not.toContain('Alice,Developer')
	})

	it('exports the selected rows from the cell context menu', async () => {
		const download = captureDownload()

		renderUI(
			<Grid
				exportable={['csv']}
				columns={columns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set([1]) }}
			/>,
		)

		const cell = screen.getAllByRole('cell').find((node) => node.textContent?.includes('Alice'))

		if (!cell) throw new Error('no cell containing "Alice"')

		fireEvent.contextMenu(cell)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		const blob = download.blob()

		const text = await blob.text()

		// Alice (id 1) is selected: the cell-menu export drops the unselected Bob.
		expect(text).toContain('Alice,Developer')

		expect(text).not.toContain('Bob,Designer')
	})

	it('matches the selection by raw key, as the row checkboxes do', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set(['2']) }}
			/>,
		)

		// The key `'2'` is text and the row keys are numbers, so no row is
		// selected and the export takes every row.
		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')
	})

	it('falls back to every row when the selection is empty', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={rows}
				getKey={getKey}
				selection={{ defaultValue: new Set<number>() }}
			/>,
		)

		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')
	})

	it("replaces a built-in type's behavior with an object entry's onExport", () => {
		const onExport = vi.fn()

		renderUI(
			<Grid exportable={[{ csv: { onExport } }]} columns={columns} rows={rows} getKey={getKey} />,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(onExport).toHaveBeenCalledTimes(1)

		// The grid resolves each column's `sortable` default before handing them to
		// the export context, so compare rows exactly and columns by id/value only.
		const context = onExport.mock.calls[0]?.[0]

		expect(context.rows).toEqual(rows)

		expect(context.columns.map((column: GridColumn<Row>) => column.id)).toEqual(['name', 'role'])
	})

	it('hands onExport the data columns alone, as the built-in exporters read them', () => {
		const onExport = vi.fn()

		renderUI(
			<Grid
				exportable={[{ csv: { onExport } }]}
				columns={[
					{ id: 'select', selectable: true },
					...columns,
					{ id: 'actions', actions: () => null },
				]}
				rows={rows}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		const context = onExport.mock.calls[0]?.[0]

		expect(context.columns.map((column: GridColumn<Row>) => column.id)).toEqual(['name', 'role'])
	})

	it('supports a custom export type via onExport, labeled generically', () => {
		const onExport = vi.fn()

		renderUI(
			<Grid exportable={[{ pdf: { onExport } }]} columns={columns} rows={rows} getKey={getKey} />,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to pdf' }))

		expect(onExport).toHaveBeenCalledTimes(1)
	})

	it('resolves every type key of a multi-type object entry, not just the first', () => {
		const csv = vi.fn()

		const pdf = vi.fn()

		renderUI(
			<Grid
				exportable={[{ csv: { onExport: csv }, pdf: { onExport: pdf } }]}
				columns={columns}
				rows={rows}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		openExportSubmenu()

		// Both keys resolve to their own action; the second is no longer dropped.
		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(csv).toHaveBeenCalledTimes(1)

		rightClickHeader('Name')

		openExportSubmenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to pdf' }))

		expect(pdf).toHaveBeenCalledTimes(1)
	})

	it('drops an entry naming an unknown type with no onExport', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderUI(<Grid exportable={['csv', 'pdf']} columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Export to pdf' })).toBeNull()

		expect(warn).toHaveBeenCalled()
	})

	// A server-paginated grid holds only the page it was handed; `exportable.rows`
	// supplies the full list the engine can't reach on its own.
	const pageRow: Row[] = [{ id: 1, name: 'Alice', role: 'Developer' }]

	const allRows: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer' },
		{ id: 2, name: 'Bob', role: 'Designer' },
		{ id: 3, name: 'Carol', role: 'Manager' },
	]

	it('exports a synchronous exportable.rows list, not just the loaded page', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, rows: () => allRows }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
				pagination={{ manual: true, rowCount: allRows.length }}
			/>,
		)

		// Off-page rows the engine never held still make the export.
		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')

		expect(text).toContain('Carol,Manager')
	})

	it('awaits an async exportable.rows server function before downloading', async () => {
		const download = captureDownload()

		const fetchAll = vi.fn().mockResolvedValue(allRows)

		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, rows: fetchAll }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
				pagination={{ manual: true, rowCount: allRows.length }}
			/>,
		)

		openExportMenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(fetchAll).toHaveBeenCalledTimes(1)

		// The download waits for the fetch to resolve rather than firing on click.
		await waitFor(() => expect(download.createObjectURL).toHaveBeenCalledTimes(1))

		const blob = download.blob()

		expect(await blob.text()).toContain('Carol,Manager')
	})

	it('swaps the download icon for a spinner while an async export is in flight', async () => {
		const download = captureDownload()

		const server = deferred<Row[]>()

		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, rows: () => server.promise }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		const trigger = screen.getByRole('button', { name: 'Export' })

		// At rest the trigger carries the download icon and no spinner.
		expect(trigger.querySelector('svg.lucide-download')).not.toBeNull()

		expect(trigger.querySelector('[data-slot="loading-spinner"]')).toBeNull()

		openExportMenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		// While the fetch is pending the spinner replaces the icon (the two never
		// render side by side) and the trigger gates re-activation.
		await waitFor(() =>
			expect(trigger.querySelector('[data-slot="loading-spinner"]')).not.toBeNull(),
		)

		expect(trigger.querySelector('svg.lucide-download')).toBeNull()

		// The trigger gates activation with `aria-disabled`, not `disabled`, so it
		// stays focusable. A click while busy opens no menu.
		expect(trigger).toHaveAttribute('aria-disabled', 'true')

		expect(trigger).toBeEnabled()

		fireEvent.click(trigger)

		expect(screen.queryByRole('menuitem', { name: 'Export to CSV' })).toBeNull()

		expect(trigger).toBeCollapsed()

		server.resolve(allRows)

		// Settling restores the icon, drops the spinner, and ends the gate.
		await waitFor(() => expect(trigger.querySelector('[data-slot="loading-spinner"]')).toBeNull())

		expect(trigger.querySelector('svg.lucide-download')).not.toBeNull()

		expect(trigger).not.toHaveAttribute('aria-disabled')

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		openExportMenu()

		expect(screen.getByRole('menuitem', { name: 'Export to CSV' })).toBeInTheDocument()
	})

	it('lets exportable.rows win over an active selection', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, rows: () => allRows }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
				selection={{ defaultValue: new Set([1]) }}
			/>,
		)

		// Selecting Alice does not narrow the export: `exportable.rows` supplies them all.
		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')

		expect(text).toContain('Carol,Manager')
	})

	it('feeds the exportable.rows list into an onExport override', () => {
		const onExport = vi.fn()

		renderUI(
			<Grid
				exportable={{ types: [{ csv: { onExport } }], rows: () => allRows }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(onExport).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rows: allRows }))
	})

	it('swallows a rejected exportable.rows with a dev-only warning, downloading nothing', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {})

		const download = captureDownload()

		renderUI(
			<Grid
				exportable={{
					types: ['csv'],
					toolbar: true,
					rows: () => Promise.reject(new Error('server down')),
				}}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		openExportMenu()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		await waitFor(() => expect(error).toHaveBeenCalled())

		expect(download.createObjectURL).not.toHaveBeenCalled()
	})

	// The "Exporting" overlay: the indicator for an async export, and the only one a
	// grid without the opt-in toolbar dropdown has.

	const overlay = () => document.querySelector('[data-slot="grid-export-overlay"]')

	it('covers the grid with an Exporting overlay while a menu-fired export is in flight', async () => {
		const download = captureDownload()

		const server = deferred<Row[]>()

		renderUI(
			<Grid
				// Menus only: no toolbar trigger to spin, which is the case the overlay exists for.
				exportable={{ types: ['csv'], rows: () => server.promise }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		expect(overlay()).toBeNull()

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		await waitFor(() => expect(overlay()).not.toBeNull())

		// A live region that mounts with its text is often not spoken, so the
		// shared announcer speaks the wait, and the spinner is hidden.
		expect(overlay()?.querySelector('[data-slot="loading-spinner"]')).toHaveAttribute(
			'aria-hidden',
			'true',
		)

		expect(overlay()?.querySelector('output:not([aria-hidden])')).toBeNull()

		expect(overlay()?.textContent).toContain('Exporting')

		await expectAnnouncement('Exporting')

		server.resolve(allRows)

		await waitFor(() => expect(overlay()).toBeNull())

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)
	})

	it('lifts the overlay when an export fails, rather than covering the grid for good', async () => {
		const _error = vi.spyOn(console, 'error').mockImplementation(() => {})

		const server = deferred<Row[]>()

		renderUI(
			<Grid
				exportable={{ types: ['csv'], rows: () => server.promise }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		await waitFor(() => expect(overlay()).not.toBeNull())

		server.reject(new Error('server down'))

		await waitFor(() => expect(overlay()).toBeNull())
	})

	it('leaves a synchronous export uncovered, because there is no wait to report', () => {
		const download = captureDownload()

		renderUI(<Grid exportable={['csv']} columns={columns} rows={rows} getKey={getKey} />)

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		expect(download.createObjectURL).toHaveBeenCalledTimes(1)

		expect(overlay()).toBeNull()
	})

	it('spins the toolbar trigger for an export fired from a right-click menu', async () => {
		captureDownload()

		const server = deferred<Row[]>()

		renderUI(
			<Grid
				exportable={{ types: ['csv'], toolbar: true, rows: () => server.promise }}
				columns={columns}
				rows={pageRow}
				getKey={getKey}
			/>,
		)

		// Held before the run: while loading, the spinner's label joins the trigger's
		// accessible name, so the by-name query no longer finds it.
		const trigger = screen.getByRole('button', { name: 'Export' })

		rightClickHeader('Name')

		fireEvent.click(screen.getByRole('menuitem', { name: 'Export to CSV' }))

		// One pending count feeds both indicators, so the trigger reflects an export it
		// didn't start rather than sitting idle beside the overlay.
		await waitFor(() =>
			expect(trigger.querySelector('[data-slot="loading-spinner"]')).not.toBeNull(),
		)

		expect(overlay()).not.toBeNull()

		server.resolve(allRows)

		await waitFor(() => expect(overlay()).toBeNull())

		expect(trigger.querySelector('svg.lucide-download')).not.toBeNull()
	})
})

describe('Grid export under grouping', () => {
	type Row = { id: number; name: string; role: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'select', selectable: true },
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
	]

	const people: Row[] = [
		{ id: 1, name: 'Alice', role: 'Developer' },
		{ id: 2, name: 'Bob', role: 'Designer' },
		{ id: 3, name: 'Carol', role: 'Developer' },
		{ id: 4, name: 'Dave', role: 'Designer' },
	]

	const getKey = (row: Row) => row.id

	it('exports every leaf, not one row per group', async () => {
		// Client grouping runs before sorting, so the sorted row model is the
		// group-header rows and each header's `original` is its first leaf's
		// datum. Walking that model exported "Alice" and "Bob" alone.
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
			/>,
		)

		// The grouped column keeps its place, so the columns export in their own order.
		expect(text).toContain('Alice,Developer')

		expect(text).toContain('Bob,Designer')

		expect(text).toContain('Carol,Developer')

		expect(text).toContain('Dave,Designer')
	})

	it('exports the leaves of a collapsed group, whatever its expansion', async () => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role', defaultExpanded: false }}
			/>,
		)

		expect(text).toContain('Carol,Developer')

		expect(text).toContain('Dave,Designer')
	})

	it.each([
		[
			['Designer', 'Developer'],
			['Bob', 'Dave', 'Alice', 'Carol'],
		],
		[
			['Developer', 'Designer'],
			['Alice', 'Carol', 'Bob', 'Dave'],
		],
	])('exports the groups in the order of the row manager, %j', async (order, names) => {
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role', rowGroups: order.map((key) => ({ key })) }}
			/>,
		)

		const exported = text
			.split(/\r?\n/)
			.slice(1)
			.map((line) => line.split(',')[0])

		expect(exported).toEqual(names)
	})

	it('honors an active selection under grouping', async () => {
		// Group-header ids never appear in the mirrored selection state, so the
		// selection read as empty and silently fell back to the full set.
		const text = await exportCsv(
			<Grid
				exportable={{ types: ['csv'], toolbar: true }}
				columns={columns}
				rows={people}
				getKey={getKey}
				groupBy={{ value: 'role' }}
				selection={{ defaultValue: new Set([3]) }}
			/>,
		)

		expect(text).toContain('Carol,Developer')

		expect(text).not.toContain('Alice,Developer')

		expect(text).not.toContain('Bob,Designer')

		expect(text).not.toContain('Dave,Designer')
	})
})

describe('useGridExportActions', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
	]

	const rows: Row[] = [
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
	]

	/**
	 * Renders the hook's result (the labels it resolved and its pending flag)
	 * and exposes the actions for a test to run. A probe component rather than
	 * `renderHook`, matching how the rest of this suite drives hooks.
	 */
	function Probe(props: {
		rows: GridExportRows<Row>
		onExport?: (context: { rows: Row[] }) => void
		columns?: GridColumn<Row>[]
		exportable?: GridExportable<Row>
	}) {
		const { actions, pending } = useGridExportActions<Row>({
			columns: props.columns ?? columns,
			rows: props.rows,
			exportable: props.exportable ?? [{ csv: { onExport: props.onExport } }],
		})

		return (
			<div>
				<span data-testid="pending">{String(pending)}</span>

				{actions.map((action) => (
					<button key={action.type} type="button" onClick={() => void action.run()}>
						{action.label}
					</button>
				))}
			</div>
		)
	}

	it('resolves one action per configured type, labeled as the grid labels its own', () => {
		const onExport = vi.fn()

		renderUI(<Probe rows={() => rows} onExport={onExport} />)

		fireEvent.click(screen.getByRole('button', { name: 'Export to CSV' }))

		// The caller's rows reach the exporter through the same context the grid builds.
		expect(onExport).toHaveBeenCalledWith(expect.objectContaining({ rows, columns }))
	})

	it('prints in the direction of the page, because it has no grid', () => {
		const root = document.documentElement

		root.style.direction = 'rtl'

		onTestFinished(() => {
			root.style.removeProperty('direction')
		})

		renderUI(<Probe rows={() => rows} exportable={['print']} />)

		const iframe = captureAppended(
			() => fireEvent.click(screen.getByRole('button', { name: 'Print' })),
			'iframe',
		)

		const page = new DOMParser().parseFromString(iframe.srcdoc, 'text/html')

		expect(page.documentElement.dir).toBe('rtl')
	})

	it('stays settled through a synchronous export, because there is nothing to wait on', () => {
		renderUI(<Probe rows={() => rows} onExport={() => {}} />)

		fireEvent.click(screen.getByRole('button', { name: 'Export to CSV' }))

		expect(screen.getByTestId('pending')).toHaveTextContent('false')
	})

	it('reports pending across an async round-trip, settling once it resolves', async () => {
		const server = deferred<Row[]>()

		const onExport = vi.fn()

		renderUI(<Probe rows={() => server.promise} onExport={onExport} />)

		fireEvent.click(screen.getByRole('button', { name: 'Export to CSV' }))

		await waitFor(() => expect(screen.getByTestId('pending')).toHaveTextContent('true'))

		server.resolve(rows)

		await waitFor(() => expect(screen.getByTestId('pending')).toHaveTextContent('false'))

		expect(onExport).toHaveBeenCalledWith(expect.objectContaining({ rows }))
	})

	it('hands onExport the data columns alone, after an async round-trip too', async () => {
		const server = deferred<Row[]>()

		const onExport = vi.fn()

		renderUI(
			<Probe
				columns={[{ id: 'select', selectable: true }, ...columns]}
				rows={() => server.promise}
				onExport={onExport}
			/>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Export to CSV' }))

		server.resolve(rows)

		await waitFor(() => expect(onExport).toHaveBeenCalledWith({ columns, rows }))
	})
})
