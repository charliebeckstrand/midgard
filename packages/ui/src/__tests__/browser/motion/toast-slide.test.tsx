import { useEffect } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import type { ToastPosition } from '../../../components/toast'
import { Toast, ToastProvider, useToast } from '../../../components/toast'
import type { ToastContextValue } from '../../../components/toast/context'
import { act, getSlot, present, renderUI, screen } from '../../helpers'
import { frame } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/**
 * A toast comes in on the slide of an overlay panel. It goes the full way from the
 * edge of the screen, and it does not fade.
 *
 * Real animations are necessary, because the double of the other projects takes no
 * time.
 */
describe('the slide of a toast', () => {
	// The positions apply from the `sm` breakpoint up.
	beforeAll(() => page.viewport(960, 640))

	function renderToasts(position: ToastPosition): ToastContextValue {
		let api = {} as ToastContextValue

		function Api() {
			const value = useToast()

			useEffect(() => {
				api = value
			}, [value])

			return null
		}

		renderUI(
			<ToastProvider>
				<Api />
				<Toast position={position} />
			</ToastProvider>,
		)

		return api
	}

	const readCard = (title: string) =>
		present(screen.getByText(title).closest('li')?.firstElementChild, 'the card')

	/** The share of the card in the view, in each frame until the card is at its rest. */
	async function sampleSlide(card: HTMLElement) {
		const samples: { shown: number; top: number; opacity: number }[] = []

		await sampleMotionFrames(() => {
			const { top, bottom, height } = card.getBoundingClientRect()

			samples.push({
				shown: Math.max(0, Math.min(bottom, innerHeight) - Math.max(top, 0)) / height,
				top,
				opacity: Number(getComputedStyle(card).opacity),
			})

			return card.style.cssText === ''
		}, Boolean)

		return samples
	}

	it.each([
		['top-right', -1],
		['bottom-right', 1],
		['top', -1],
		['bottom', 1],
	] as const)('goes the full way from the edge of the screen at %s', async (position, way) => {
		const api = renderToasts(position)

		act(() => {
			api.toast({ title: 'Saved', description: 'Your changes are safe.', duration: Infinity })
		})

		const samples = await sampleSlide(readCard('Saved'))

		const rest = samples.at(-1) ?? { shown: 0, top: 0 }

		expect(samples[0]?.shown).toBe(0)

		expect(rest.shown).toBe(1)

		expect(samples.filter(({ shown }) => shown > 0.02 && shown < 0.98).length).toBeGreaterThan(4)

		expect(new Set(samples.map(({ opacity }) => opacity))).toEqual(new Set([1]))

		// The card comes from its own edge, and it goes one way.
		for (const [index, { top }] of samples.entries()) {
			const off = (top - rest.top) * way

			expect(off).toBeGreaterThanOrEqual(-0.001)

			const before = samples[index - 1]

			if (before) expect(off).toBeLessThanOrEqual((before.top - rest.top) * way + 0.001)
		}
	})

	// The scroll holds the padding of the stack, so an empty stack still has a box at
	// a full edge.
	it('takes a press while it holds a toast, and leaves each press to the page when it is empty', async () => {
		const api = renderToasts('bottom')

		const viewport = getSlot(document, 'toast-viewport')

		const list = present(viewport.querySelector('ol'), 'the list')

		const x = innerWidth - 32

		expect(list.getBoundingClientRect().height).toBe(16)

		expect(viewport.contains(document.elementFromPoint(x, innerHeight - 8))).toBe(false)

		act(() => {
			api.toast({ title: 'Saved', duration: Infinity })
		})

		const card = readCard('Saved')

		await sampleSlide(card)

		const { right, bottom } = card.getBoundingClientRect()

		// With no safe-area inset, the toast floats 1rem clear of each edge.
		expect([innerWidth - right, innerHeight - bottom]).toEqual([16, 16])

		expect(card.contains(document.elementFromPoint(x, bottom - 4))).toBe(true)

		// The list itself takes a press, so its scrollbar does too.
		expect(document.elementFromPoint(x, bottom + 8)).toBe(list)

		// The page takes a press above the stack.
		const { top } = present(card.closest('li'), 'the item').getBoundingClientRect()

		expect(viewport.contains(document.elementFromPoint(x, top - 4))).toBe(false)
	})

	it('starts off the edge of the screen when a newer toast comes one frame later', async () => {
		const api = renderToasts('bottom-right')

		act(() => {
			api.toast({ title: 'First', duration: Infinity })
		})

		const card = readCard('First')

		await frame()

		act(() => {
			api.toast({ title: 'Second', duration: Infinity })
		})

		// The slide starts while the layout animation of its item runs.
		const [slide] = await sampleMotionFrames(
			() => card.getAnimations(),
			({ length }) => length > 0,
		)

		const start = String(
			(slide?.effect as KeyframeEffect | undefined)?.getKeyframes()[0]?.translate,
		)

		// The start covers the height of the card and the full gap to the edge, which the
		// newer toast made larger.
		expect(Number(/\+ ([\d.]+)px/.exec(start)?.[1])).toBeGreaterThan(card.offsetHeight + 16)
	})
})
