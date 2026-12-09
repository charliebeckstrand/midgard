import { hydrateRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { List, ListDescription, ListItem, ListLabel } from '../../components/list'
import type { ListVariant } from '../../recipes/kata/list'
import { act, allBySlot, attach, frames, getSlot, unmountAtCleanup } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'

const items = Array.from({ length: 80 }, (_, at) => ({
	id: String(at),
	label: `Row ${at}`,
	description: `The description of row ${at}`,
}))

const VARIANTS: ListVariant[] = ['separated', 'outline', 'plain', 'solid', 'bare']

const STEPS = ['xs', 'sm', 'md', 'lg', 'xl'] as const

/** A list of label and description rows in a scroll region at a density step. */
function region(variant: ListVariant, step: string, virtualize: boolean) {
	return (
		<div data-density={step}>
			<div data-scroll-region style={{ height: 400, overflow: 'auto' }}>
				<List items={items} getKey={(item) => item.id} variant={variant} virtualize={virtualize}>
					{(item) => (
						<ListItem>
							<ListLabel>{item.label}</ListLabel>
							<ListDescription>{item.description}</ListDescription>
						</ListItem>
					)}
				</List>
			</div>
		</div>
	)
}

/** The height of each row, in pixels. */
function rowHeights(container: ParentNode): number[] {
	return allBySlot(container, 'list-item').map((row) => row.getBoundingClientRect().height)
}

/** The scroll region of the list. */
function scroller(container: HTMLElement): HTMLElement {
	return getSlot(container, 'list').parentElement as HTMLElement
}

/**
 * A windowed list gives each row one height in CSS, and pads the rows outside
 * the window at that height and the gap. The server paint thus has the scroll
 * height that the list has after hydration, at each density step.
 */
describe('List window first paint (real browser)', () => {
	describe.each(VARIANTS)('%s', (variant) => {
		it.each(STEPS)('keeps the scroll height through hydration at %s', async (step) => {
			const container = attach(serverMarkup(region(variant, step, true)))

			const before = scroller(container).scrollHeight

			const error = vi.spyOn(console, 'error')

			act(() => {
				unmountAtCleanup(hydrateRoot(container, region(variant, step, true)))
			})

			// The rows measure and the scroller reports after hydration.
			await frames()

			expect(error).not.toHaveBeenCalled()

			expect(scroller(container).scrollHeight).toBeNear(before, 1)
		})

		it.each(STEPS)('fits a label and a description line at %s', (step) => {
			const windowed = attach(serverMarkup(region(variant, step, true)))

			const free = attach(serverMarkup(region(variant, step, false)))

			// The default height of a windowed row is the height that the row has
			// with no fixed height, so neither the rows nor their text move.
			const natural = rowHeights(free).slice(0, 3)

			rowHeights(windowed)
				.slice(0, 3)
				.forEach((height, index) => {
					expect(height, `row ${index}`).toBeNear(natural[index] ?? Number.NaN, 0.5)
				})
		})
	})
})
