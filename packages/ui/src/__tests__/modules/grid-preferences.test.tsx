import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import type { GridColumn, GridPreferences } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { fireEvent, renderUI, screen } from '../helpers'

/**
 * The consolidated `preferences` snapshot seeds every column dimension's initial
 * state in one prop (order, hidden, sizing, pins) equivalent to setting each
 * binding's `defaultValue`, and applied at first render so it lands server-side
 * (no post-mount reflow). An explicit per-binding value/defaultValue wins over
 * the snapshot for that dimension.
 */
describe('Grid preferences', () => {
	type Row = { id: number; name: string; role: string; team: string }

	const columns: GridColumn<Row>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name, value: (row) => row.name },
		{ id: 'role', title: 'Role', cell: (row) => row.role, value: (row) => row.role },
		{ id: 'team', title: 'Team', cell: (row) => row.team, value: (row) => row.team },
	]

	const rows: Row[] = [{ id: 1, name: 'Ada', role: 'Dev', team: 'Core' }]

	const getKey = (row: Row) => row.id

	const headerOrder = () =>
		screen
			.getAllByRole('columnheader')
			.map((th) => th.getAttribute('data-grid-col'))
			.filter(Boolean)

	/** Opens the Auto-size parent of the Name header's context menu, where both fits live. */
	const openAutoSize = () => {
		const header = screen
			.getAllByRole('columnheader')
			.find((th) => th.textContent?.includes('Name'))

		if (!header) throw new Error('no Name header')

		fireEvent.contextMenu(header)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Auto-size' }))
	}

	/** Opens the column manager and saves a preset, and returns the snapshot. */
	const savePreset = (onSavePreset: ReturnType<typeof vi.fn>) => {
		fireEvent.click(screen.getByRole('button', { name: 'Save as preset' }))

		return onSavePreset.mock.lastCall?.[0] as GridPreferences
	}

	it('saves the widths and the pins in a preset, beside the order and the hidden ids', () => {
		const onSavePreset = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				resizable
				preferences={{ columnSizing: { name: 240 }, pinning: { team: 'left' }, hidden: ['role'] }}
				columnManager={{ defaultOpen: true, onSavePreset }}
			/>,
		)

		expect(savePreset(onSavePreset)).toEqual({
			order: ['name', 'role', 'team'],
			hidden: ['role'],
			columnSizing: { name: 240 },
			pinning: { team: 'left' },
		})
	})

	it('saves a pin that the reader set at run time', () => {
		const onSavePreset = vi.fn()

		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} columnManager={{ onSavePreset }} />,
		)

		const header = screen
			.getAllByRole('columnheader')
			.find((th) => th.textContent?.includes('Role'))

		if (!header) throw new Error('no Role header')

		fireEvent.contextMenu(header)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Pin' }))

		fireEvent.click(screen.getByRole('menuitem', { name: 'Pin right' }))

		fireEvent.contextMenu(header)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Manage columns' }))

		expect(savePreset(onSavePreset).pinning).toEqual({ role: 'right' })
	})

	it('saves a width that the reader set at run time, and the column it set', () => {
		const onSavePreset = vi.fn()

		const onValueChange = vi.fn()

		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				resizable
				columnSizing={{ onValueChange }}
				columnManager={{ toolbar: true, onSavePreset }}
			/>,
		)

		const separator = screen.getByRole('separator', { name: 'Resize Name' })

		separator.focus()

		fireEvent.keyDown(separator, { key: 'ArrowRight' })

		fireEvent.click(screen.getByRole('button', { name: 'Manage columns' }))

		// The preset holds what the grid reported, as a bound consumer holds it.
		expect(savePreset(onSavePreset).columnSizing).toEqual(onValueChange.mock.lastCall?.[0])

		expect(onValueChange.mock.lastCall?.[0]).toHaveProperty('name')
	})

	it('restores the layout of a saved preset through preferences', () => {
		const onSavePreset = vi.fn()

		const { unmount } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				resizable
				preferences={{ columnSizing: { name: 240 }, pinning: { team: 'left' } }}
				columnManager={{ defaultOpen: true, onSavePreset }}
			/>,
		)

		const preset = savePreset(onSavePreset)

		unmount()

		const { container } = renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} resizable preferences={preset} />,
		)

		const widths = Array.from(container.querySelectorAll('colgroup col')).map(
			(col) => (col as HTMLElement).style.width,
		)

		expect(widths).toContain('240px')

		expect(container.querySelector('th[data-grid-col="team"]')?.className).toContain('sticky')
	})

	it('applies the order from preferences', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				preferences={{ order: ['team', 'name', 'role'] }}
			/>,
		)

		expect(headerOrder()).toEqual(['team', 'name', 'role'])
	})

	it('hides columns listed in preferences', () => {
		renderUI(
			<Grid columns={columns} rows={rows} getKey={getKey} preferences={{ hidden: ['role'] }} />,
		)

		expect(headerOrder()).toEqual(['name', 'team'])
	})

	it('seeds column widths from preferences into the colgroup', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				resizable
				preferences={{ columnSizing: { name: 240 } }}
			/>,
		)

		// The fixed-layout <colgroup> renders the seeded width (autosize doesn't run
		// in jsdom, so this is the pure engine seed: SSR would paint the same).
		const cols = container.querySelectorAll('colgroup col')
		const nameCol = Array.from(cols).find((c) => (c as HTMLElement).style.width === '240px')

		expect(nameCol).toBeDefined()
	})

	it('pins a column from preferences', () => {
		const { container } = renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				preferences={{ pinning: { team: 'left' } }}
			/>,
		)

		expect(container.querySelector('th[data-grid-col="team"]')?.className).toContain('sticky')
	})

	it('an explicit binding wins over the preference for that dimension', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				preferences={{ order: ['team', 'name', 'role'] }}
				columnOrder={{ defaultValue: ['role', 'team', 'name'] }}
			/>,
		)

		expect(headerOrder()).toEqual(['role', 'team', 'name'])
	})

	it.each([
		['Auto-size all columns', 'Auto-size columns'],
		['Reset column widths', 'Reset widths'],
	])('confirms "%s" while a sizing preference is in play', (action, confirm) => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				preferences={{ columnSizing: { name: 240 } }}
			/>,
		)

		openAutoSize()

		fireEvent.click(screen.getByRole('menuitem', { name: action }))

		// The action detours through the confirmation instead of running outright.
		// Each action confirms with its own copy.
		expect(screen.getByText(`${action}?`)).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Keep my widths' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: confirm })).toBeInTheDocument()
	})

	it('runs "Auto-size all columns" unprompted without a sizing preference', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} />)

		openAutoSize()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Auto-size all columns' }))

		// No confirmation: the action runs (and saves the widths it sets).
		expect(screen.queryByText('Auto-size all columns?')).not.toBeInTheDocument()
	})

	it('runs "Auto-size all columns" unprompted after a reset gave the saved widths back', () => {
		renderUI(
			<Grid
				columns={columns}
				rows={rows}
				getKey={getKey}
				preferences={{ columnSizing: { name: 240 } }}
			/>,
		)

		openAutoSize()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Reset column widths' }))

		fireEvent.click(screen.getByRole('button', { name: 'Reset widths' }))

		openAutoSize()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Auto-size all columns' }))

		// The dialog can animate out, so the check reads the copy of this action.
		expect(screen.queryByText('Auto-size all columns?')).not.toBeInTheDocument()
	})

	it('ignores an empty order so the declaration order stands', () => {
		renderUI(<Grid columns={columns} rows={rows} getKey={getKey} preferences={{ order: [] }} />)

		expect(headerOrder()).toEqual(['name', 'role', 'team'])
	})

	it('finds each number column id that a hidden set or a column group holds as text', () => {
		const onHiddenChange = vi.fn()

		renderUI(
			<Grid
				columns={columns.map((column, index) => ({ ...column, id: index }))}
				rows={rows}
				getKey={getKey}
				preferences={{ hidden: ['0'] }}
				columnManager={{ defaultOpen: true, onHiddenChange }}
				columnGroups={[{ id: 'crew', title: 'Crew', columns: ['2'] }]}
			/>,
		)

		// The group leads, and the hidden column is gone.
		expect(headerOrder()).toEqual(['2', '1'])

		fireEvent.click(screen.getByRole('checkbox', { name: 'Show Name' }))

		expect(onHiddenChange).toHaveBeenCalledExactlyOnceWith(new Set())

		expect(headerOrder()).toEqual(['2', '0', '1'])
	})
})
