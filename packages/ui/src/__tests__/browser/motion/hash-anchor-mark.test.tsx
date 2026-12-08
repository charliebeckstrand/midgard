import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { HashAnchor } from '../../../docs/kit/hash-anchor.tsx'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { renderUI, screen } from '../../helpers'
import { frame, nextPaint } from '../../helpers/frames'

/** The alpha of a computed color, such as `oklab(0.5 0.1 -0.2 / 0.5)`, or 1 with no alpha. */
function readAlpha(color: string): number {
	const alpha = /\/\s*([\d.]+)\)$/.exec(color)?.[1]

	return alpha === undefined ? 1 : Number(alpha)
}

/** The `#` mark of the link: its width, its opacity, and the alpha of its color. */
function readMark(link: HTMLElement) {
	const mark = link.firstElementChild as HTMLElement

	const style = getComputedStyle(mark)

	// The plain mark is inline, so its computed width is `auto`: read its box.
	return {
		width: mark.getBoundingClientRect().width,
		opacity: Number(style.opacity),
		alpha: readAlpha(style.color),
	}
}

/**
 * A button, then a heading with a hash anchor. The id of the heading is not
 * the target of the link, so a click does not move the focus to the target.
 */
async function renderAnchor({ reveal = false, reduced = false } = {}) {
	renderUI(
		<ReducedMotionContext value={createFixedStore(reduced)}>
			<button type="button">Before</button>
			<h2>
				<HashAnchor to="playground" reveal={reveal}>
					Playground
				</HashAnchor>
			</h2>
		</ReducedMotionContext>,
	)

	await nextPaint()

	return screen.getByRole('link', { name: 'Playground' })
}

/**
 * The hash anchor of a docs heading. The `#` mark shows in a color at half
 * alpha at rest. Keyboard focus and hover change it to the full color. The
 * opacity does not change (CONVENTIONS §5.14). A focus that does not match
 * `:focus-visible`, such as the focus of a click, does not change the color.
 * The forced-colors half is `../forced/hash-anchor-mark.test.tsx`.
 */
describe('HashAnchor', () => {
	it('shows the mark at rest, and keeps it out of the name and the text', async () => {
		const link = await renderAnchor()

		expect(link.getAttribute('href')).toBe('#playground')

		expect(screen.getByRole('heading').textContent).toBe('Playground')

		expect(readMark(link).width).toBeGreaterThan(0)

		expect(readMark(link).alpha).toBe(0.5)
	})

	it('fills the mark on keyboard focus and fades it back on blur', async () => {
		const link = await renderAnchor()

		screen.getByRole('button').focus()

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(link)

		await expect.poll(() => readMark(link).alpha).toBe(1)

		await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

		await expect.poll(() => readMark(link).alpha).toBe(0.5)
	})

	it('keeps the mark faded for the focus of a click', async () => {
		const link = await renderAnchor()

		await userEvent.click(link)

		// The pointer leaves, so only the focus can fill the mark.
		await userEvent.hover(screen.getByRole('button'))

		expect(document.activeElement).toBe(link)

		expect(link.matches(':focus-visible')).toBe(false)

		await expect.poll(() => readMark(link).alpha).toBe(0.5)
	})

	it('fills the mark while a mouse hovers the link', async () => {
		const link = await renderAnchor()

		await userEvent.hover(link)

		await expect.poll(() => readMark(link).alpha).toBe(1)

		await userEvent.hover(screen.getByRole('button'))

		await expect.poll(() => readMark(link).alpha).toBe(0.5)
	})
})

/**
 * Real-Motion check of a hash anchor with `reveal`, as the name of a prop.
 * Keyboard focus and hover open the slot of the `#` mark and fade the mark in.
 * A blur and a leave hide the mark again. A focus that does not match
 * `:focus-visible`, such as the focus of a click, does not show the mark.
 */
describe('HashAnchor with reveal (real Motion)', () => {
	it('shows the mark on keyboard focus, and keeps it out of the name and the text', async () => {
		const link = await renderAnchor({ reveal: true })

		expect(link.getAttribute('href')).toBe('#playground')

		expect(screen.getByRole('heading').textContent).toBe('Playground')

		expect(readMark(link)).toMatchObject({ width: 0, opacity: 0 })

		screen.getByRole('button').focus()

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(link)

		await expect.poll(() => readMark(link).opacity).toBe(1)

		expect(readMark(link).width).toBeGreaterThan(0)

		await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

		await expect.poll(() => readMark(link)).toMatchObject({ width: 0, opacity: 0 })
	})

	it('shows no mark for the focus of a click', async () => {
		const link = await renderAnchor({ reveal: true })

		await userEvent.click(link)

		// The pointer leaves, so only the focus can show the mark.
		await userEvent.hover(screen.getByRole('button'))

		expect(document.activeElement).toBe(link)

		expect(link.matches(':focus-visible')).toBe(false)

		await expect.poll(() => readMark(link)).toMatchObject({ width: 0, opacity: 0 })
	})

	it('shows the mark while a mouse hovers the link', async () => {
		const link = await renderAnchor({ reveal: true })

		await userEvent.hover(link)

		await expect.poll(() => readMark(link).opacity).toBe(1)

		expect(readMark(link).width).toBeGreaterThan(0)

		await userEvent.hover(screen.getByRole('button'))

		await expect.poll(() => readMark(link)).toMatchObject({ width: 0, opacity: 0 })
	})

	it('opens the slot at once under reduced motion, while the mark fades in', async () => {
		const link = await renderAnchor({ reveal: true, reduced: true })

		// The keys move the focus to the link and back to the button, and the mark
		// closes. A script focus after a keyboard focus matches `:focus-visible`,
		// so the frames start in the task of the focus.
		screen.getByRole('button').focus()

		await userEvent.keyboard('{Tab}{Shift>}{Tab}{/Shift}')

		await expect.poll(() => readMark(link)).toMatchObject({ width: 0, opacity: 0 })

		link.focus()

		expect(link.matches(':focus-visible')).toBe(true)

		// The width of each frame of the fade, after the slot starts to open. The
		// fade can start one frame before the width lands.
		const widths: number[] = []

		for (let mark = readMark(link); mark.opacity < 1; mark = readMark(link)) {
			if (mark.width > 0) widths.push(mark.width)

			await frame()
		}

		const { width } = readMark(link)

		// A tween of the width gives a frame with a part of the width.
		expect(width).toBeGreaterThan(0)

		expect(widths.length).toBeGreaterThan(0)

		expect(widths.every((value) => value === width)).toBe(true)
	})
})
