import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import { present, renderUI, screen, waitFor } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/**
 * A held panel that mounts open plays no entrance. After a close, it rests in a
 * hidden `<Activity>`. When the Activity shows again, Motion mounts the element
 * again and sets each value to its `initial` value. If `initial` is the open
 * target, the height goes to the open height at once, and the open does not
 * animate. The docs sidebar showed this: each section mounts open.
 *
 * Real Motion is necessary: the instant mock removes the motion.
 */
const PANEL = '[data-slot="collapse-panel"]'

const panel = () => present(document.querySelector(PANEL), PANEL)

const toggle = () => userEvent.click(screen.getByRole('button', { name: 'Toggle' }))

/**
 * The heights of the panel on each frame where it shows, until `done` is true.
 * It throws when `done` is still false at the deadline.
 */
async function heights(done: () => boolean): Promise<number[]> {
	const samples: number[] = []

	await sampleMotionFrames(
		() => {
			if (done()) return true

			const node = document.querySelector(PANEL)

			if (node && getComputedStyle(node).display !== 'none') {
				samples.push(node.getBoundingClientRect().height)
			}

			return false
		},
		(finished) => finished,
		{ deadline: budget(5000) },
	)

	return samples
}

const modes = [
	['fade', 'always'],
	['slide', 'always'],
	['fade', 'lazy'],
	['slide', 'lazy'],
] as const

describe('the open of a held Collapse panel that mounts open (real Motion)', () => {
	it.each(modes)('animates the height of a %s panel (mount=%s) again', async (animate, mount) => {
		const onOpenComplete = vi.fn()

		renderUI(
			<Collapse animate={animate} mount={mount} defaultOpen onOpenComplete={onOpenComplete}>
				<CollapseTrigger>Toggle</CollapseTrigger>
				<CollapsePanel>
					<div style={{ height: 120 }} />
				</CollapsePanel>
			</Collapse>,
		)

		await toggle()

		// The close lands, and the hold hides the panel.
		await waitFor(() => expect(getComputedStyle(panel()).display).toBe('none'))

		const opening = heights(() => onOpenComplete.mock.calls.length > 0)

		await toggle()

		const samples = await opening

		expect(panel().getBoundingClientRect().height).toBe(120)

		// The open starts from zero and goes through the heights between.
		expect(samples.filter((height) => height > 1 && height < 119).length).toBeGreaterThan(0)
	})
})
