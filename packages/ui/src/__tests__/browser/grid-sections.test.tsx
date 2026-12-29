import { beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import type { GridColumn, GridProps } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { getSlot, present, renderUI, screen, waitFor } from '../helpers'

type Row = { id: number; name: string; tens: string }

const rows: Row[] = Array.from({ length: 300 }, (_, id) => ({
	id,
	name: `Row ${id}`,
	tens: `Tens ${Math.floor(id / 10)}`,
}))

const columns: GridColumn<Row>[] = [
	{ id: 'name', title: 'Name', value: (row) => row.name, cell: (row) => row.name },
	{ id: 'id', title: 'Id', value: (row) => row.id, cell: (row) => row.id },
]

const byTens = ({ tens }: Row) => tens

function renderGrid(props: Partial<GridProps<Row>> = {}) {
	return renderUI(
		<Grid<Row>
			columns={columns}
			rows={rows.slice(0, 30)}
			getKey={(row) => row.id}
			rowSection={byTens}
			hover
			phoneColumns={['name']}
			maxHeight="400px"
			header={{ position: 'sticky' }}
			sort={{ toolbar: false }}
			{...props}
		/>,
	).container
}

/** The row that holds `text`. */
const findRow = (text: string) =>
	present(
		[...document.querySelectorAll('tbody tr')].find((row) => row.textContent?.startsWith(text)),
		`row ${text}`,
	)

/** The first cell of the row that holds `text`. */
const findCell = (text: string) => present(findRow(text).querySelector('td'), `cell ${text}`)

/** The left edge of the text of `element`. */
function measureStart(element: Element) {
	const range = document.createRange()

	range.selectNodeContents(element)

	return range.getBoundingClientRect().left
}

describe('sections of a grid', () => {
	beforeAll(() => page.viewport(1000, 800))

	it('has equal space above and below each subtitle', () => {
		renderGrid()

		for (const text of ['Tens 0', 'Tens 1']) {
			const { paddingTop, paddingBottom } = getComputedStyle(findCell(text))

			expect(paddingTop).toBe(paddingBottom)

			expect(Number.parseFloat(paddingTop)).toBeGreaterThan(0)
		}
	})

	it('sets the digits of a subtitle as text outside the grid does', () => {
		renderGrid()

		const figures = (element: Element) => getComputedStyle(element).fontVariantNumeric

		expect(figures(findCell('Row 0'))).toBe('tabular-nums')

		expect(figures(findCell('Tens 0'))).toBe(figures(document.body))
	})

	it('sets a subtitle in medium weight', () => {
		renderGrid()

		expect(getComputedStyle(findCell('Tens 0')).fontWeight).toBe('500')
	})

	it('does not light a subtitle under the pointer', async () => {
		renderGrid()

		const paint = (text: string) => getComputedStyle(findCell(text)).backgroundImage

		await userEvent.hover(findRow('Row 1'))

		expect(paint('Row 1')).not.toBe('none')

		await userEvent.hover(findRow('Tens 0'))

		expect(paint('Tens 0')).toBe('none')
	})

	it('keeps each subtitle with its rows as the window scrolls', async () => {
		const onLoadMore = vi.fn()

		const container = renderGrid({ rows, infiniteScroll: { onLoadMore, hasMore: true } })

		const scroll = getSlot(container, 'grid-scroll')

		await waitFor(() => findRow('Tens 0'))

		// The rows mount near the view only.
		expect(container.querySelectorAll('tbody tr').length).toBeLessThan(rows.length)

		scroll.scrollTop = scroll.scrollHeight

		await waitFor(() => {
			scroll.scrollTop = scroll.scrollHeight

			expect(findRow('Tens 29').nextElementSibling).toHaveTextContent('Row 290')

			expect(findRow('Row 299')).toBeInTheDocument()
		})

		// The window measures a subtitle by this index.
		expect(findRow('Tens 29')).toHaveAttribute('data-index')

		// The rows of the window take their own heights, so the browser must not hold the scroll too.
		expect(getComputedStyle(scroll)).toHaveProperty('overflowAnchor', 'none')

		// The sections stand the infinite scroll down.
		expect(onLoadMore).not.toHaveBeenCalled()
	})
})

describe('sections of a grid on a phone', () => {
	beforeAll(() => page.viewport(375, 800))

	it('ends a section with no rule in the phone layout', () => {
		renderGrid()

		const rule = (text: string) => getComputedStyle(findRow(text)).borderBottomWidth

		expect(rule('Row 8')).toBe('1px')

		expect(rule('Row 9')).toBe('0px')
	})

	it('has half the space above the first subtitle, and equal space around the others', () => {
		renderGrid()

		const measure = (text: string) => {
			const { paddingTop, paddingBottom } = getComputedStyle(findCell(text))

			return Number.parseFloat(paddingTop) / Number.parseFloat(paddingBottom)
		}

		expect(measure('Tens 0')).toBe(0.5)

		expect(measure('Tens 1')).toBe(1)
	})

	it('starts a subtitle at the edge of the pictures', () => {
		renderGrid({
			phoneLead: () => (
				<span data-testid="lead" className="size-full">
					Lead
				</span>
			),
		})

		const [lead] = screen.getAllByTestId('lead')

		expect(measureStart(findCell('Tens 0'))).toBeNear(measureStart(present(lead, 'lead')), 1)
	})

	it('starts a subtitle at the edge of the titles with no picture', () => {
		renderGrid()

		expect(measureStart(findCell('Tens 0'))).toBeNear(measureStart(screen.getByText('Row 0')), 1)
	})
})
