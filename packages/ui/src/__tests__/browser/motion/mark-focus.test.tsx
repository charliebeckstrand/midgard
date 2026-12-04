import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Input } from '../../../components/input'
import { AppearanceProvider } from '../../../providers/appearance'
import { UIProvider } from '../../../providers/ui'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame: the box of the ring that travels, if one shows, and whether the second button clears its own ring. */
type Sample = { ring: DOMRect | null; arriving: boolean }

/** Two buttons far apart, so the ring travels a long way between them. */
function Toolbar() {
	return (
		<UIProvider>
			<div style={{ display: 'flex', gap: 240 }}>
				<Button>First</Button>
				<Button>Second</Button>
			</div>
		</UIProvider>
	)
}

/** The ring that travels, if one shows. */
function focusMark(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-slot="focus-mark"]')
}

/** Samples each frame of the ring until it rests, while `move` runs. */
async function sampleRing(target: HTMLElement, move: () => Promise<unknown>): Promise<Sample[]> {
	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			samples.push({
				ring: focusMark()?.getBoundingClientRect() ?? null,
				arriving: target.dataset.focusArriving !== undefined,
			})

			return samples
		},
		(read) => read.some(({ ring }) => ring !== null) && read.at(-1)?.ring === null,
		{ during: move },
	)

	return samples
}

describe('the focus ring of the document', () => {
	it('travels from the last keyboard focus, and hands over to the CSS ring of the new element', async () => {
		renderUI(<Toolbar />)

		const first = screen.getByRole('button', { name: 'First' })

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(first)

		await nextPaint()

		const samples = await sampleRing(second, () => userEvent.keyboard('{Tab}'))

		const travel = samples.filter(({ ring }) => ring !== null)

		expect(travel.length).toBeGreaterThan(1)

		// While the ring travels, the new element clears its own ring.
		expect(travel.every(({ arriving }) => arriving)).toBe(true)

		// The ring moves toward the second button.
		const lefts = travel.map(({ ring }) => ring?.left ?? 0)

		expect(lefts.at(-1)).toBeGreaterThan(lefts[0] ?? 0)

		// At rest, no ring travels, and the second button paints its own ring.
		expect(samples.at(-1)?.arriving).toBe(false)

		expect(second.matches(':focus-visible')).toBe(true)
	})

	it('shows the CSS ring at once for the first keyboard focus', async () => {
		renderUI(<Toolbar />)

		await userEvent.keyboard('{Tab}')

		expect(focusMark()).toBeNull()

		expect(screen.getByRole('button', { name: 'First' }).dataset.focusArriving).toBeUndefined()
	})

	it('does not travel to a focus from a pointer, which shows no ring', async () => {
		renderUI(<Toolbar />)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.click(screen.getByRole('button', { name: 'Second' }))

		expect(focusMark()).toBeNull()
	})

	it('does not travel to a text field that a click focuses, which shows its ring', async () => {
		renderUI(
			<UIProvider>
				<Button>First</Button>
				<Input aria-label="Order number" />
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.click(screen.getByRole('textbox', { name: 'Order number' }))

		expect(focusMark()).toBeNull()
	})

	it('ends the travel at once when the new element moves', async () => {
		renderUI(<Toolbar />)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{Tab}')

		expect(focusMark()).not.toBeNull()

		second.style.marginInlineStart = '40px'

		await nextPaint()

		await nextPaint()

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})

	it("does not travel under an AppearanceProvider whose mark animate is 'none'", async () => {
		renderUI(
			<AppearanceProvider font={false} mark={{ animate: 'none' }}>
				<Toolbar />
			</AppearanceProvider>,
		)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(second)

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})
})
