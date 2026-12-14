import { describe, expect, it } from 'vitest'
import type { GridColumn } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { present, renderUI, waitFor } from '../../helpers'

// The ink of a glyph and the edge of the value text can miss by a hairline, up to this much.
const GLYPH_SLACK = 1.5

/**
 * Leading header-affordance alignment against a real layout engine. The reorder
 * grip precedes the column title, but its visible glyph must sit over the
 * column's cell values, not a step to their right. Lucide glyphs are optically
 * inset within their box, so a box flush to the cell padding still reads
 * misaligned; the recipe pulls the grip left by that inset. The gap between
 * glyph ink and the value only resolves in a browser, where `getBBox` and the
 * screen CTM give the glyph's true on-screen position. The pin button of a
 * pinned column comes after the title, so the title leads, and it aligns with
 * the cell values.
 */
describe('grid header affordance alignment (real browser)', () => {
	type Person = { id: number; name: string; email: string }

	const people: Person[] = [
		{ id: 1, name: 'Wade Cooper', email: 'wade@example.com' },
		{ id: 2, name: 'Arlene McCoy', email: 'arlene@example.com' },
	]

	const columns: GridColumn<Person>[] = [
		{ id: 'name', title: 'Name', cell: (row) => row.name },
		{ id: 'email', title: 'Email', cell: (row) => row.email },
	]

	type Dir = 'ltr' | 'rtl'

	// The leading visible ink x (client px) of the affordance svg in a header: the
	// left edge in LTR, and the right edge in RTL, where the glyph leads from the
	// right. The svg box can be flush to the cell padding while the drawn glyph
	// sits inset, so measure the glyph's user-space bbox mapped through the screen CTM.
	function ink(container: HTMLElement, columnId: string, dir: Dir): number {
		const svg = present<SVGGraphicsElement>(
			container.querySelector(`th[data-grid-col="${columnId}"] svg`),
			'the header glyph',
		)

		const bbox = svg.getBBox()

		const ctm = svg.getScreenCTM()

		if (!ctm) return svg.getBoundingClientRect()[dir === 'ltr' ? 'left' : 'right']

		const point = (svg.ownerSVGElement ?? (svg as unknown as SVGSVGElement)).createSVGPoint()

		point.x = dir === 'ltr' ? bbox.x : bbox.x + bbox.width

		point.y = bbox.y

		return point.matrixTransform(ctm).x
	}

	/** The leading edge of the cell value: its left in LTR, and its right in RTL. */
	function value(container: HTMLElement, columnId: string, dir: Dir): number {
		const span = present(
			container.querySelector(`td[data-grid-col="${columnId}"] span`),
			'the cell value',
		)

		return span.getBoundingClientRect()[dir === 'ltr' ? 'left' : 'right']
	}

	// In a right-to-left grid the affordance leads from the right, so its pull is
	// toward the inline start. The glyph's right ink then meets the right edge of
	// the value.
	it.each(['ltr', 'rtl'] as const)(
		'aligns the reorder grip with the column cell values (%s)',
		async (dir) => {
			const { container } = renderUI(
				<div dir={dir} style={{ width: '640px' }}>
					<Grid
						columnReorder
						columns={columns}
						rows={people}
						getKey={(row) => row.id}
						columnOrder={{ defaultValue: ['name', 'email'] }}
					/>
				</div>,
			)

			await waitFor(() =>
				expect(container.querySelector('td[data-grid-col="name"]')).not.toBeNull(),
			)

			// The grip's drawn dots land within a glyph-edge hairline of where the value
			// text starts, not the cell-padding-sized step the un-nudged box would show.
			for (const id of ['name', 'email']) {
				expect(ink(container, id, dir)).toBeNear(value(container, id, dir), GLYPH_SLACK)
			}
		},
	)

	/** The leading edge of the title of a header: its left in LTR, and its right in RTL. */
	function title(container: HTMLElement, columnId: string, dir: Dir): number {
		const span = present(
			container.querySelector(`th[data-grid-col="${columnId}"] [data-grid-content]`),
			'the header title',
		)

		return span.getBoundingClientRect()[dir === 'ltr' ? 'left' : 'right']
	}

	it.each(['ltr', 'rtl'] as const)(
		'aligns the title of a pinned column with the column cell values (%s)',
		async (dir) => {
			const pinned: GridColumn<Person>[] = [
				{ id: 'name', title: 'Name', cell: (row) => row.name, pinned: 'left' },
				{ id: 'email', title: 'Email', cell: (row) => row.email },
			]

			const { container } = renderUI(
				<div dir={dir} style={{ width: '640px' }}>
					<Grid columns={pinned} rows={people} getKey={(row) => row.id} />
				</div>,
			)

			await waitFor(() =>
				expect(container.querySelector('td[data-grid-col="name"]')).not.toBeNull(),
			)

			expect(title(container, 'name', dir)).toBeNear(value(container, 'name', dir), GLYPH_SLACK)
		},
	)
})
