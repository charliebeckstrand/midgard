import { type CSSProperties, type ReactNode, useRef } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Input } from '../../../components/input'
import { RadioCard, RadioGroup } from '../../../components/radio'
import { Toolbar } from '../../../components/toolbar'
import { useA11yRoving } from '../../../hooks/a11y/use-a11y-roving'
import { AppearanceProvider } from '../../../providers/appearance'
import { UIProvider } from '../../../providers/ui'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame: the box of the ring that travels, if one shows, and whether the second button clears its own ring. */
type Sample = { ring: DOMRect | null; arriving: boolean }

/**
 * A toolbar of buttons far apart, so the ring travels a long way between them.
 * The arrow keys rove its buttons.
 */
function Tools({ count = 2 }: { count?: number }) {
	const names = ['First', 'Second', 'Third'].slice(0, count)

	return (
		<UIProvider>
			<Toolbar aria-label="Tools" style={{ gap: 240 }}>
				{names.map((name) => (
					<Button key={name}>{name}</Button>
				))}
			</Toolbar>
		</UIProvider>
	)
}

/**
 * A roving container whose arrow keys move the focus between each button and
 * each text field in it, in the layout that `style` gives.
 */
function Rove({ style, children }: { style?: CSSProperties; children: ReactNode }) {
	const ref = useRef<HTMLDivElement>(null)

	const handleKeyDown = useA11yRoving(ref, {
		itemSelector: 'button, input',
		orientation: 'horizontal',
	})

	return (
		<UIProvider>
			<div ref={ref} role="toolbar" aria-label="Rove" onKeyDown={handleKeyDown} style={style}>
				{children}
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

/** The colors of `shadow` that show: each color that is not the transparent `rgba(0, 0, 0, 0)`. */
function visibleColors(shadow: string): string[] {
	return (shadow.match(/(?:rgba?|oklch|color)\([^)]*\)/g) ?? []).filter(
		(color) => color !== 'rgba(0, 0, 0, 0)',
	)
}

/**
 * Real-browser check of the focus ring that travels, for full motion.
 * `reduced-motion/mark-focus.test.tsx` and `forced/mark-focus.test.tsx` hold
 * the halves where the ring does not travel.
 */
describe('the focus ring of the document', () => {
	it('travels on an arrow key in a roving container, and hands over to the CSS ring of the new element', async () => {
		renderUI(<Tools />)

		const first = screen.getByRole('button', { name: 'First' })

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(first)

		await nextPaint()

		const samples = await sampleRing(second, () => userEvent.keyboard('{ArrowRight}'))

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

	it('shows the CSS ring at once for a Tab between two controls of the page', async () => {
		renderUI(
			<UIProvider>
				<div style={{ display: 'flex', gap: 240 }}>
					<Button>First</Button>
					<Button>Second</Button>
				</div>
			</UIProvider>,
		)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(second)

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})

	it('shows the CSS ring at once for a Tab into a roving container', async () => {
		renderUI(
			<UIProvider>
				<div style={{ display: 'flex', gap: 240 }}>
					<Button>Page</Button>
					<Toolbar aria-label="Tools">
						<Button>First</Button>
					</Toolbar>
				</div>
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'First' }))

		expect(focusMark()).toBeNull()
	})

	it('shows the CSS ring at once for an arrow key that repeats', async () => {
		renderUI(<Tools />)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		// A held key sends each press after the first with `repeat`.
		document.activeElement?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'ArrowRight', repeat: true, bubbles: true }),
		)

		expect(document.activeElement).toBe(second)

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})

	it('travels on an arrow key between two radio buttons of one group', async () => {
		renderUI(
			<UIProvider>
				<RadioGroup aria-label="Speed" style={{ gap: 120 }}>
					<RadioCard name="speed" value="standard" title="Standard" defaultChecked />
					<RadioCard name="speed" value="express" title="Express" />
				</RadioGroup>
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const samples = await sampleRing(document.body, () => userEvent.keyboard('{ArrowDown}'))

		expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Express' }))

		expect(samples.filter(({ ring }) => ring !== null).length).toBeGreaterThan(1)
	})

	it('shows the CSS ring at once for the first keyboard focus', async () => {
		renderUI(<Tools />)

		await userEvent.keyboard('{Tab}')

		expect(focusMark()).toBeNull()

		expect(screen.getByRole('button', { name: 'First' }).dataset.focusArriving).toBeUndefined()
	})

	it('does not travel to a focus from a pointer, which shows no ring', async () => {
		renderUI(<Tools />)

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
		renderUI(<Tools />)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{ArrowRight}')

		expect(focusMark()).not.toBeNull()

		second.style.marginInlineStart = '40px'

		await nextPaint()

		await nextPaint()

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})

	it("does not travel under an AppearanceProvider whose mark animate is 'none'", async () => {
		renderUI(
			<AppearanceProvider mark={{ animate: 'none' }}>
				<Tools />
			</AppearanceProvider>,
		)

		const second = screen.getByRole('button', { name: 'Second' })

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{ArrowRight}')

		expect(document.activeElement).toBe(second)

		expect(focusMark()).toBeNull()

		expect(second.dataset.focusArriving).toBeUndefined()
	})

	it('travels to a text field from the keyboard, and the field frame clears its ring', async () => {
		renderUI(
			<Rove style={{ display: 'flex', gap: 120 }}>
				<Button>First</Button>
				<Input aria-label="Order number" />
			</Rove>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const input = screen.getByRole('textbox', { name: 'Order number' })

		let painter: HTMLElement | null = null

		let travelRing = ''

		const samples = await sampleRing(document.body, async () => {
			await userEvent.keyboard('{ArrowRight}')

			painter = document.querySelector<HTMLElement>('[data-focus-arriving]')

			if (painter !== null) travelRing = getComputedStyle(painter, '::after').boxShadow
		})

		expect(document.activeElement).toBe(input)

		expect(samples.filter(({ ring }) => ring !== null).length).toBeGreaterThan(1)

		// The frame of the field gives the offset of its ring: it paints the ring, not the input.
		expect(painter).not.toBeNull()

		expect(painter).not.toBe(input)

		expect(painter).toContainElement(input)

		// While the ring travels, the frame clears its own ring. At rest, the ring shows.
		expect(visibleColors(travelRing)).toEqual([])

		expect(
			visibleColors(getComputedStyle(painter as unknown as HTMLElement, '::after').boxShadow),
		).not.toEqual([])

		expect(document.querySelector('[data-focus-arriving]')).toBeNull()
	})

	it('does not travel into another layer, such as the portal of a popover', async () => {
		renderUI(
			<Rove style={{ display: 'flex', gap: 240 }}>
				<Button>Page</Button>
				{/* The marker that `Portal` stamps on the node of each surface. */}
				<div data-floating-ui-portal="">
					<Button>Popover</Button>
				</div>
			</Rove>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{ArrowRight}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Popover' }))

		expect(focusMark()).toBeNull()
	})

	it('does not travel from a ring that is out of view', async () => {
		renderUI(
			<Rove>
				<Button>First</Button>
				<div style={{ height: 200 }} />
				<Button>Second</Button>
				<div style={{ height: 4000 }} />
			</Rove>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		const first = screen.getByRole('button', { name: 'First' })

		const scroller = document.scrollingElement ?? document.documentElement

		scroller.scrollTop = first.getBoundingClientRect().bottom + scroller.scrollTop + 10

		await nextPaint()

		expect(
			screen.getByRole('button', { name: 'Second' }).getBoundingClientRect().top,
		).toBeGreaterThan(0)

		await userEvent.keyboard('{ArrowRight}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Second' }))

		expect(focusMark()).toBeNull()

		scroller.scrollTop = 0
	})

	it('does not travel a jump longer than the height of the viewport', async () => {
		renderUI(
			<Rove style={{ position: 'fixed', inset: 0, height: window.innerHeight * 2 }}>
				<Button>First</Button>
				<div style={{ height: window.innerHeight + 40 }} />
				<Button>Second</Button>
			</Rove>,
		)

		await userEvent.keyboard('{Tab}')

		await nextPaint()

		await userEvent.keyboard('{ArrowRight}')

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Second' }))

		expect(focusMark()).toBeNull()
	})
})
