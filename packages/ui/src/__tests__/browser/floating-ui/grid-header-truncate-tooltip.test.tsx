import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Grid } from '../../../modules/grid'
import { frames, renderUI, screen, waitFor } from '../../helpers'
import { pressResize, resizeHandle } from '../helpers/resize-handle'
import { textOverflow } from '../helpers/text-overflow'
import { tooltipAfterHover } from '../helpers/tooltip'

/**
 * Column-header truncation tooltip against the real floating engine and real
 * layout. The jsdom suite can't see overflow (`scrollWidth`/`clientWidth` are 0)
 * and mocks `@floating-ui/react`, so the hover tooltip only surfaces here. A
 * narrow controlled column width forces the header to truncate (auto-fit stands
 * down while `columnSizing` is controlled). Both the sortable path (title inside
 * the sort button) and the plain path are exercised.
 */
describe('grid header truncation tooltip (real browser)', () => {
	type Row = { id: number; name: string }

	const longTitle = 'A very long column title that overflows its narrow header'

	const rows: Row[] = [{ id: 1, name: 'Ada' }]

	const getKey = (row: Row) => row.id

	const narrow = { value: { name: 80 } }

	it.each([
		['a sortable', true],
		['a non-sortable', false],
	])('shows a tooltip with the full title when %s header is truncated', async (_, sortable) => {
		renderUI(
			<Grid
				resizable
				columns={[{ id: 'name', title: longTitle, sortable, cell: (row) => row.name }]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText(longTitle))

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longTitle)
	})

	// The suffix sits beside the title, so the title must shrink and truncate
	// and leave the suffix in the header.
	it.each([
		['a sortable', true],
		['a non-sortable', false],
	])('truncates the title beside the suffix of %s header', async (_, sortable) => {
		renderUI(
			<Grid
				resizable
				columns={[
					{
						id: 'name',
						title: longTitle,
						suffix: <button type="button">About</button>,
						sortable,
						cell: (row) => row.name,
					},
				]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		const title = screen.getByText(longTitle)

		expect(textOverflow(title)).toBeGreaterThan(0)

		const header = screen.getByRole('columnheader').getBoundingClientRect()

		const suffix = screen.getByRole('button', { name: 'About' }).getBoundingClientRect()

		expect(suffix.right).toBeLessThanOrEqual(header.right)

		expect(suffix.left).toBeGreaterThanOrEqual(title.getBoundingClientRect().right)
	})

	/** Tabs from a button before the grid to the sort button, and gives the sort button. */
	const tabToSort = vi.defineHelper(async (name: string) => {
		const before = screen.getByRole('button', { name: 'before' })

		// The pointer rests on the button before the grid, so a hover on the
		// title cannot open the tooltip.
		await userEvent.hover(before)

		// A real Tab, not `sort.focus()`. The tooltip opens on a focus that matches
		// `:focus-visible`, and an earlier test can leave a pointer input.
		before.focus()

		await userEvent.tab()

		const sort = screen.getByRole('button', { name })

		expect(document.activeElement).toBe(sort)

		return sort
	})

	// The sort button takes the focus, so the button is the trigger of the tooltip.
	// The tooltip echoes the title, which is already in the name of the button,
	// so the button takes no description from it.
	it('shows the tooltip when the keyboard focuses the sort button of a truncated header', async () => {
		const { container } = renderUI(
			<>
				<button type="button">before</button>

				<Grid
					resizable
					columns={[{ id: 'name', title: longTitle, sortable: true, cell: (row) => row.name }]}
					columnSizing={narrow}
					rows={rows}
					getKey={getKey}
				/>
			</>,
		)

		const sort = await tabToSort(`Sort by ${longTitle}`)

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longTitle)

		expect(sort).not.toHaveAttribute('aria-describedby')

		expect(container.querySelector('[data-grid-content]')).not.toHaveAttribute('aria-describedby')
	})

	// A title that is not a string leaves the column id in the name of the
	// button, so the tooltip describes the button with the visible title.
	it('describes the sort button by the tooltip when the title is not a string', async () => {
		renderUI(
			<>
				<button type="button">before</button>

				<Grid
					resizable
					columns={[
						{ id: 'name', title: <em>{longTitle}</em>, sortable: true, cell: (row) => row.name },
					]}
					columnSizing={narrow}
					rows={rows}
					getKey={getKey}
				/>
			</>,
		)

		const sort = await tabToSort('Sort by name')

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longTitle)

		expect(sort).toBeDescribedBy(tip)
	})

	it('suppresses the tooltip while a column drag-resize is in flight', async () => {
		const { container } = renderUI(
			<Grid
				resizable
				columns={[{ id: 'name', title: longTitle, cell: (row) => row.name }]}
				columnSizing={narrow}
				rows={rows}
				getKey={getKey}
			/>,
		)

		// Baseline: the clipped title arms its tooltip on hover.
		await userEvent.hover(screen.getByText(longTitle))

		await screen.findByRole('tooltip')

		// Press the column's resize handle and drag, without releasing.
		const held = pressResize(resizeHandle(container, longTitle))

		// The release ends the drag even when the wait below fails. Its document
		// listeners otherwise stay, and later cases move the mouse into the drag.
		onTestFinished(held.release)

		held.move(-30)

		// The in-flight resize holds the overflow tooltip closed, though the title is
		// still clipped and still hovered.
		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
	})

	it('reveals the header tooltip for a title clipped by a sub-tenth-of-a-pixel amount', async (ctx) => {
		// The header shares the cell's overflow detector, so it shared the dead zone:
		// a title clipped by a fraction of a pixel (the ellipsis painted) read as
		// fitting, withholding the tooltip until the column shrank further. The
		// detector now arms at the first device sub-pixel of overflow, so target the
		// band the prior tenth-of-a-pixel slack missed: a clip under 0.1px where
		// scroll/client still round equal yet a Range measures the title wider.
		const titleSpan = (root: HTMLElement) =>
			root.querySelector<HTMLElement>('th[data-grid-col="name"] span.truncate')

		const column = { id: 'name', title: longTitle, cell: (row: Row) => row.name } as const

		// Container-scoped throughout: the pointer can be parked over the grid from
		// an earlier test, auto-opening the hover tooltip whose content duplicates
		// the title and makes a document-wide text query ambiguous.
		const settledSpan = async (root: HTMLElement) => {
			await waitFor(() => expect(titleSpan(root)).not.toBeNull())

			await frames()

			const span = titleSpan(root)

			if (!span) throw new Error('header title span not found')

			return span
		}

		// Probe: title content width and the fixed header chrome (sort/resize/padding).
		const probe = renderUI(
			<Grid
				resizable
				columns={[column]}
				columnSizing={{ value: { name: 300 } }}
				rows={rows}
				getKey={getKey}
			/>,
		)

		const probed = await settledSpan(probe.container)

		const boundary = probed.scrollWidth + (300 - probed.clientWidth)

		probe.unmount()

		let deadZone: number | undefined

		// Step finely (the device sub-pixel is ~1/64px) across the fit boundary (the
		// integer-rounded chrome estimate can sit a fraction off) to land a clip
		// under a tenth of a pixel, what the old slack let slip.
		for (
			let width = boundary + 0.6;
			width >= boundary - 1.5 && deadZone === undefined;
			width -= 0.02
		) {
			const { container, unmount } = renderUI(
				<Grid
					resizable
					columns={[column]}
					columnSizing={{ value: { name: width } }}
					rows={rows}
					getKey={getKey}
				/>,
			)

			const span = await settledSpan(container)

			if (span.scrollWidth === span.clientWidth) {
				const overflow = textOverflow(span)

				if (overflow > 0.02 && overflow < 0.1) deadZone = width
			}

			unmount()
		}

		// Where scroll/client round apart on any fractional clip, no dead-zone width
		// exists for the detector to miss and the assertion has nothing to bite on.
		if (deadZone === undefined)
			return ctx.skip(
				'no sub-tenth-pixel dead-zone width exists in this environment (font/rounding dependent)',
			)

		// No tooltip from an earlier width is left. Only this grid is mounted
		// after it, so the next tooltip is the one of this header.
		await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

		const { container } = renderUI(
			<Grid
				resizable
				columns={[column]}
				columnSizing={{ value: { name: deadZone } }}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await settledSpan(container)

		// Hover a locator under the column-header scope, not the span. An element
		// gives the driver a text selector, and the driver derives that selector
		// from the DOM as it stands. The parked pointer can open the tooltip before
		// the selector resolves, and the tooltip content repeats the title. One
		// selector then matches two nodes, which is a strict mode violation. The
		// scope holds the portaled tooltip out, so the match stays single.
		await page.getByRole('columnheader').getByText(longTitle).hover()

		const tip = await screen.findByRole('tooltip')

		expect(tip).toHaveTextContent(longTitle)
	})

	it('shows no tooltip when the title fits the header (precise detection)', async () => {
		renderUI(
			<Grid
				resizable
				columns={[{ id: 'name', title: 'Name', cell: (row) => row.name }]}
				columnSizing={{ value: { name: 360 } }}
				rows={rows}
				getKey={getKey}
			/>,
		)

		await userEvent.hover(screen.getByText('Name'))

		// A short title in a wide header does not overflow; no tooltip should open
		// even after the hover delay (guards against a sub-pixel false positive).
		expect(await tooltipAfterHover()).toBeNull()
	})
})
