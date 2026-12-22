import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { frames, present, renderUI, screen, waitFor } from '../../helpers'
import { pressResize, resizeHandle } from '../helpers/resize-handle'
import { settledRect } from '../helpers/sample'
import { textOverflow } from '../helpers/text-overflow'
import { tooltipAfterHover } from '../helpers/tooltip'
import { pause } from '../helpers/wall-clock'

/**
 * Cell truncation tooltip against the real floating engine and real layout. The
 * jsdom suite can't see overflow (`scrollWidth`/`clientWidth` are 0) and mocks
 * `@floating-ui/react`, so the hover tooltip only surfaces here. A narrow
 * controlled column width forces the cell to truncate (auto-fit stands down
 * while `columnSizing` is controlled).
 */
describe('grid cell truncation tooltip (real browser)', () => {
	type Row = { id: number; name: string }

	const longName = 'A very long name that overflows its narrow column'

	const rows: Row[] = [{ id: 1, name: longName }]

	const getKey = (row: Row) => row.id

	const nameColumn: GridColumn<Row> = { id: 'name', title: 'Name', cell: (row) => row.name }

	const narrow = { value: { name: 80 } }

	/**
	 * Waits past the hover delay, and then asserts that no cell can open a
	 * tooltip, and that none is open.
	 *
	 * The reveal wrap mounts only where the component decides to reveal
	 * (`grid-cell-content.tsx`), so no cell-scoped trigger says that no tooltip
	 * *can* open. The second assertion says only that none has opened yet. That
	 * reads the same whether the decision was right or the machinery is dead. The
	 * header keeps its own trigger, hence the `td` scope.
	 */
	const expectNoCellTooltip = vi.defineHelper(async (container: HTMLElement) => {
		const tooltip = await tooltipAfterHover()

		expect(container.querySelectorAll('td [data-slot="tooltip-trigger"]')).toHaveLength(0)

		expect(tooltip).toBeNull()
	})

	it('shows a tooltip with the full content when the cell is truncated', async () => {
		renderUI(
			<Grid resizable columns={[nameColumn]} columnSizing={narrow} rows={rows} getKey={getKey} />,
		)

		await userEvent.hover(screen.getByText(longName))

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longName)
	})

	it('keeps the keyboard focus on a clipped link, and reveals the cell on a later hover', async () => {
		const linkRows: Row[] = [
			{ id: 1, name: `First ${longName}` },
			{ id: 2, name: `Second ${longName}` },
		]

		renderUI(
			<Grid
				resizable
				columns={[{ ...nameColumn, cell: (row) => <a href={`#${row.id}`}>{row.name}</a> }]}
				columnSizing={narrow}
				rows={linkRows}
				getKey={getKey}
			/>,
		)

		const [first, second] = screen.getAllByRole('link') as [HTMLElement, HTMLElement]

		// The header has controls ahead of the links, so the focus walks to the first link.
		for (let step = 0; step < 6 && document.activeElement !== first; step++) {
			await userEvent.tab()

			await frames(2)
		}

		expect(document.activeElement).toBe(first)

		await userEvent.tab()

		await frames(2)

		expect(document.activeElement).toBe(second)

		await userEvent.hover(first)

		expect(await screen.findByRole('tooltip')).toHaveTextContent(`First ${longName}`)

		expect(document.activeElement).toBe(second)
	})

	it('supersedes the tooltip content with a cellTooltip node', async () => {
		renderUI(
			<Grid
				resizable
				columns={[{ ...nameColumn, cellTooltip: () => 'Full name on file' }]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText(longName))

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent('Full name on file')
	})

	it('disables the tooltip when cellTooltip returns null', async () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={[{ ...nameColumn, cellTooltip: () => null }]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText(longName))

		// The tooltip would open at the 250ms hover delay if enabled; wait past it
		// (no pointer-leave to cancel) and assert none surfaced.
		await expectNoCellTooltip(container)
	})

	it('shows no tooltip when the content fits the column (precise detection)', async () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={[nameColumn]}
				columnSizing={{ value: { name: 360 } }}
				rows={[{ id: 1, name: 'Ada' }]}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText('Ada'))

		// A short value in a wide column does not overflow; no tooltip should open
		// even after the hover delay (guards against a sub-pixel false positive).
		await expectNoCellTooltip(container)
	})

	it('stops showing the tooltip after the column widens past its content', async () => {
		function Harness() {
			const [name, setName] = useState(80)

			return (
				<>
					<button type="button" onClick={() => setName(800)}>
						Widen
					</button>

					<Grid
						resizable
						columns={[nameColumn]}
						columnSizing={{ value: { name } }}
						rows={rows}
						getKey={getKey}
					/>
				</>
			)
		}

		renderUI(<Harness />)

		// Narrow column: the cell truncates and tooltips on hover.
		await userEvent.hover(screen.getByText(longName))

		await screen.findByRole('tooltip')

		// The open tooltip takes the pointer (WCAG 2.2 SC 1.4.13), and it can cover
		// the Widen button. Escape dismisses it, as a reader can.
		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('tooltip')).not.toBeInTheDocument())

		// Widen past the content (the click also moves the pointer off the cell).
		await userEvent.click(screen.getByRole('button', { name: 'Widen' }))

		// Re-hover: the cell now fits, so the overflow observer (still attached to
		// the unremounted span) has cleared truncation and no tooltip surfaces.
		await userEvent.hover(screen.getByText(longName))

		expect(await tooltipAfterHover()).toBeNull()
	})

	it('does not truncate or tooltip when truncate is false', async () => {
		const { container } = renderUI(
			<Grid
				resizable
				truncate={false}
				columns={[nameColumn]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText(longName))

		await expectNoCellTooltip(container)
	})

	it('mounts no floating-ui portal while every cell tooltip is closed', async () => {
		const many = Array.from({ length: 20 }, (_, index) => ({
			id: index,
			name: `${longName} ${index}`,
		}))

		// Context menu off so its portal can't mask the per-cell count.
		renderUI(
			<Grid
				resizable
				contextMenu={false}
				columns={[nameColumn]}
				columnSizing={narrow}
				rows={many}
				getKey={getKey}
			/>,
		)

		await screen.findByText(`${longName} 0`)

		await pause(100)

		// Twenty truncated cells, all closed: no portal nodes left in the DOM.
		expect(document.querySelectorAll('[data-floating-ui-portal]')).toHaveLength(0)
	})

	it('clips every row consistently under auto-fit past the content cap', async () => {
		// Content this wide exceeds the autosizer's per-column content cap, so the
		// column settles at the cap rather than growing to fit, and every row clips.
		const huge = `${longName} ${longName} ${longName}`

		const many = Array.from({ length: 5 }, (_, index) => ({ id: index, name: `${huge} ${index}` }))

		// Resizable + uncontrolled sizing exercises auto-fit (as the demo does).
		const { container } = renderUI(
			<div style={{ maxWidth: '240px' }}>
				<Grid resizable columns={[nameColumn]} rows={many} getKey={getKey} />
			</div>,
		)

		await screen.findByText(`${huge} 0`)

		// Wait until the column width settles.
		await settledRect(present(container.querySelector('th[data-grid-col="name"]'), 'name header'))

		const spans = container.querySelectorAll<HTMLElement>('td[data-grid-col="name"] span.truncate')

		expect(spans).toHaveLength(5)

		// Every cell overflows its box (clipped), not just some rows.
		for (const span of spans) {
			expect(span.scrollWidth).toBeGreaterThan(span.clientWidth)
		}
	})

	it('reveals the tooltip for a cell clipped by a sub-pixel amount', async (ctx) => {
		// A pointer drag lands on fractional widths. Find one where the cell clips by
		// a fraction of a pixel: scroll/client round equal (the integer test reads
		// "fits") yet a Range measures the content wider than its box; the ellipsis
		// is painted. The prior half-pixel slack left exactly this cell without a
		// tooltip until the column shrank further; the tooltip must now arm here.
		const cellSpan = (root: HTMLElement) =>
			root.querySelector<HTMLElement>('td[data-grid-col="name"] span.truncate')

		const renderAt = (width: number) =>
			renderUI(
				<Grid
					resizable
					columns={[nameColumn]}
					columnSizing={{ value: { name: width } }}
					rows={[{ id: 1, name: 'Wade Cooper' }]}
					getKey={getKey}
				/>,
			)

		// Container-scoped throughout: the pointer can be parked over the grid from
		// an earlier test, auto-opening the hover tooltip whose content duplicates
		// the cell text and makes a document-wide text query ambiguous.
		const settledSpan = async (root: HTMLElement) => {
			await waitFor(() => expect(cellSpan(root)).not.toBeNull())

			await frames()

			const span = cellSpan(root)

			if (!span) throw new Error('cell content span not found')

			return span
		}

		// Probe: the Range overflow at a known column width locates the fractional
		// fit boundary (content width plus fixed cell chrome) wherever this
		// environment's font metrics put it; a fixed window drifts off it.
		const probe = renderAt(300)

		const boundary = 300 + textOverflow(await settledSpan(probe.container))

		probe.unmount()

		let deadZone: number | undefined

		for (
			let width = boundary + 0.5;
			width >= boundary - 1.5 && deadZone === undefined;
			width -= 0.05
		) {
			const { container, unmount } = renderAt(width)

			const span = await settledSpan(container)

			// The former dead zone: integer-equal (scroll backstop misses it) yet the
			// Range shows a clip the old half-pixel slack swallowed.
			if (span.scrollWidth === span.clientWidth) {
				const overflow = textOverflow(span)

				if (overflow > 0.05 && overflow < 0.45) deadZone = width
			}

			unmount()
		}

		// Where scroll/client round apart on any fractional clip, no dead-zone width
		// exists for the detector to miss and the assertion has nothing to bite on.
		if (deadZone === undefined)
			return ctx.skip(
				'no sub-pixel dead-zone width exists in this environment (font/rounding dependent)',
			)

		const { container } = renderAt(deadZone)

		await settledSpan(container)

		// Hover a locator under the cell scope, not the span. An element gives the
		// driver a text selector, and the driver derives that selector from the DOM
		// as it stands. The parked pointer can open the tooltip before the selector
		// resolves, and the tooltip content repeats the cell text. One selector then
		// matches two nodes, which is a strict mode violation. The scope holds the
		// portaled tooltip out, so the match stays single.
		await page.getByRole('cell').getByText('Wade Cooper').hover()

		const tip = await screen.findByRole('tooltip')

		// Whichever route opened it, the tooltip must be the one this cell
		// describes, otherwise a tooltip left over from an earlier width would
		// satisfy the assertion and the detector would go untested. The attribute
		// sits on the trigger, which is not always the measured span.
		expect(container.querySelector('[aria-describedby]')?.getAttribute('aria-describedby')).toBe(
			tip.id,
		)

		expect(tip).toHaveTextContent('Wade Cooper')
	})

	it('suppresses the tooltip while a column drag-resize is in flight', async () => {
		const { container } = renderUI(
			<Grid resizable columns={[nameColumn]} columnSizing={narrow} rows={rows} getKey={getKey} />,
		)

		// Baseline: the clipped cell arms its tooltip on hover.
		await userEvent.hover(screen.getByText(longName))

		await screen.findByRole('tooltip')

		// Press the column's resize handle and drag, without releasing.
		const held = pressResize(resizeHandle(container, 'Name'))

		// The release ends the drag even when the wait below fails. Its document
		// listeners otherwise stay, and later cases move the mouse into the drag.
		onTestFinished(held.release)

		held.move(-30)

		// The in-flight resize holds the overflow tooltip closed, though the cell is
		// still clipped and still hovered.
		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
	})

	it('clips rows of differing length uniformly at a narrow width', async () => {
		// The demo names, at a width none of them fits: every row must clip with an
		// ellipsis, not just the longer ones.
		const named = [
			{ id: 1, name: 'Wade Cooper' },
			{ id: 2, name: 'Arlene McCoy' },
			{ id: 3, name: 'Devon Webb' },
		]

		const { container } = renderUI(
			<Grid
				resizable
				columns={[nameColumn]}
				columnSizing={{ value: { name: 90 } }}
				rows={named}
				getKey={getKey}
			/>,
		)

		await screen.findByText('Wade Cooper')

		// Wait until the column width settles.
		await settledRect(present(container.querySelector('th[data-grid-col="name"]'), 'name header'))

		const spans = container.querySelectorAll<HTMLElement>('td[data-grid-col="name"] span.truncate')

		expect(spans).toHaveLength(3)

		for (const span of spans) {
			expect(span.scrollWidth).toBeGreaterThan(span.clientWidth)
		}
	})
})
