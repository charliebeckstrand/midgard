import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import type { Mount } from '../../../primitives/mount'
import { renderUI, screen, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

const panel = () => document.querySelector<HTMLElement>('[data-slot="collapse-panel"]')

/** The height of the panel on each frame for 300 ms, `-1` while it is not in the tree. */
async function heightsAfter(during: () => unknown): Promise<number[]> {
	const heights: number[] = []

	const end = performance.now() + budget(300)

	const sampled = new Promise<void>((resolve) => {
		const step = () => {
			const element = panel()

			heights.push(element ? Math.round(element.getBoundingClientRect().height) : -1)

			if (performance.now() < end) requestAnimationFrame(step)
			else resolve()
		}

		requestAnimationFrame(step)
	})

	await during()

	await sampled

	return heights
}

function Disclosure({ mount, onCloseComplete }: { mount: Mount; onCloseComplete: () => void }) {
	const [open, setOpen] = useState(true)

	return (
		<Collapse mount={mount} open={open} onOpenChange={setOpen} onCloseComplete={onCloseComplete}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel>
				<div style={{ height: 120 }} />
			</CollapsePanel>
		</Collapse>
	)
}

/**
 * Real-browser check of the close of a Collapse for a reader who asks for
 * reduced motion. Motion skips the height tween and keeps the opacity tween, so
 * the height lands at once. The landing of the opacity tween then rests the
 * hold, and `onCloseComplete` fires once. If the landing did not come, a held
 * panel would stay live, and an `active` panel would stay in the tree.
 * `collapse-active-presence.test.tsx` of the `motion` instance holds the close
 * for full motion.
 */
describe('Collapse close under reduced motion (real browser)', () => {
	it.each<[Mount, string]>([
		['active', 'unmounts'],
		['always', 'rests'],
	])('under mount="%s", lands the height at once and %s the panel', async (mount) => {
		const onCloseComplete = vi.fn()

		renderUI(<Disclosure mount={mount} onCloseComplete={onCloseComplete} />)

		const heights = await heightsAfter(() =>
			userEvent.click(screen.getByRole('button', { name: 'Toggle' })),
		)

		expect(heights.filter((height) => height > 0 && height < 120)).toEqual([])

		await waitFor(() => {
			const element = panel()

			if (mount === 'active') expect(element).toBeNull()
			else expect(element && getComputedStyle(element).display).toBe('none')
		})

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})
})
