import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import { k } from '../../../recipes/kata/mark'
import { getSlot, renderUI, screen } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of the cursor mark: its row, its painted height, and whether it travels. */
type Sample = { row: string | undefined; height: number; traveling: boolean }

/** Subpixel rounding of a painted box. */
const HALF_PIXEL = 0.5

const STATES = ['California', 'Colorado', 'Connecticut', 'Delaware']

/** The open list of a combobox of four states. */
async function openList() {
	renderUI(
		<div style={{ padding: '32px', width: '320px' }}>
			<Combobox aria-label="State">
				{STATES.map((state) => (
					<ComboboxOption key={state} value={state}>
						<ComboboxLabel>{state}</ComboboxLabel>
					</ComboboxOption>
				))}
			</Combobox>
		</div>,
	)

	await userEvent.click(screen.getByRole('combobox'))

	await userEvent.keyboard('{ArrowDown}')

	const list = await screen.findByRole('listbox')

	await expect.poll(() => list.querySelector('[data-active] [data-slot="mark"]')).not.toBeNull()

	return list
}

/**
 * The roved row of a combobox list is `data-active`, which the roving code
 * sets on the DOM. One cursor mark paints the wash and the outline of that row,
 * and travels to the next roved row, with no render of a row.
 */
describe('Combobox cursor mark (real browser)', () => {
	it('travels to the next roved row and stays one mark', async () => {
		const list = await openList()

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const marker = list.querySelector<HTMLElement>('[data-slot="mark"]')

				samples.push({
					row: marker?.parentElement?.textContent ?? undefined,
					height: marker?.getBoundingClientRect().height ?? 0,
					traveling: marker?.dataset.traveling !== undefined,
				})

				return samples
			},
			(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
			{ during: () => userEvent.keyboard('{ArrowDown}') },
		)

		const active = getSlot(list, 'mark').parentElement

		expect(active).toHaveAttribute('data-active')

		expect(samples.filter(({ traveling }) => traveling).length).toBeGreaterThan(1)

		// The mark moves to the next row in the commit of the key, and travels
		// there from the box of the old row.
		expect(new Set(samples.map(({ row }) => row))).toEqual(new Set([STATES[1]]))

		// The mark travels from the box of the row that it left. A row that
		// loses `data-active` keeps the box of the mark, so the mark stretches
		// only by `k.pace.stretch`, not to the size of the list.
		const row = (active as Element).getBoundingClientRect().height

		for (const { height } of samples) {
			expect(height).toBeLessThanOrEqual(row * k.pace.stretch + HALF_PIXEL)
		}

		expect(list.querySelectorAll('[data-slot="mark"]')).toHaveLength(1)

		// The mark paints the outline of the cursor, and the row does not.
		const marker = getSlot(list, 'mark')

		expect(getComputedStyle(marker).outlineStyle).toBe('solid')

		expect(getComputedStyle(active as Element).outlineStyle).toBe('none')
	})

	it('leaves the page with the list', async () => {
		await openList()

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => document.querySelector('[role="listbox"]')).toBeNull()

		expect(document.querySelector('[data-slot="mark"]')).toBeNull()
	})
})
