import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import type { Mount } from '../../../primitives/mount'
import { getSlot, present, renderUI, screen, waitFor } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/**
 * A Collapse panel clips its content only while its height moves. At rest, the
 * focus outline of a link on the edge of the panel is not clipped.
 *
 * Real Motion is necessary: the motion targets hold the clip, and the instant
 * mock removes them.
 */
const PANEL = '[data-slot="collapse-panel"]'

const panel = () => present(document.querySelector(PANEL), PANEL)

const overflow = () => getComputedStyle(panel()).overflow

/** The height and the overflow of the panel on one frame. */
type Sample = { height: number; overflow: string }

/**
 * Reads the panel on each frame, after Motion writes its styles, until `done` is
 * true. A frame where the panel is not on the page, or where the hold hides it,
 * gives no sample. It throws when `done` is still false at the deadline.
 */
async function watch(done: () => boolean): Promise<Sample[]> {
	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			if (done()) return true

			const node = document.querySelector(PANEL)

			const style = node && getComputedStyle(node)

			if (node && style && style.display !== 'none') {
				samples.push({ height: node.getBoundingClientRect().height, overflow: style.overflow })
			}

			return false
		},
		(finished) => finished,
		{ deadline: budget(5000) },
	)

	return samples
}

/** The samples where the height of the panel is not at its open height. */
const moving = (samples: Sample[], open: number) =>
	samples.filter((sample) => sample.height < open - 1)

function Disclosure({
	className,
	...props
}: {
	animate?: 'fade' | 'slide' | false
	defaultOpen?: boolean
	mount?: Mount
	onOpenComplete?: () => void
	className?: string
}) {
	return (
		<Collapse {...props}>
			<CollapseTrigger>Toggle</CollapseTrigger>
			<CollapsePanel className={className}>
				<div style={{ height: 120 }}>
					<a href="#edge">Edge link</a>
				</div>
			</CollapsePanel>
		</Collapse>
	)
}

const toggle = () => userEvent.click(screen.getByRole('button', { name: 'Toggle' }))

const modes = [
	['fade', 'active'],
	['slide', 'active'],
	['fade', 'always'],
	['slide', 'always'],
] as const

describe('the clip of a Collapse panel (real Motion)', () => {
	it.each(['fade', 'slide', false] as const)(
		'has no clip on a panel that mounts open, animate=%s',
		(animate) => {
			renderUI(<Disclosure animate={animate} defaultOpen />)

			expect(overflow()).toBe('visible')
		},
	)

	it.each(modes)(
		'clips a %s panel (mount=%s) while it opens, and not when the open lands',
		async (animate, mount) => {
			const onOpenComplete = vi.fn()

			renderUI(<Disclosure animate={animate} mount={mount} onOpenComplete={onOpenComplete} />)

			const opening = watch(() => onOpenComplete.mock.calls.length > 0)

			await toggle()

			const samples = await opening

			await waitFor(() => expect(overflow()).toBe('visible'))

			const steps = moving(samples, panel().getBoundingClientRect().height)

			expect(steps.length).toBeGreaterThan(0)

			expect(steps.filter((sample) => sample.overflow !== 'clip')).toEqual([])
		},
	)

	it.each(['fade', 'slide'] as const)(
		'keeps a padding of the className inside the height that moves, animate=%s',
		async (animate) => {
			const onOpenComplete = vi.fn()

			renderUI(<Disclosure animate={animate} className="py-4" onOpenComplete={onOpenComplete} />)

			const opening = watch(() => onOpenComplete.mock.calls.length > 0)

			await toggle()

			const samples = await opening

			const body = getSlot(document, 'collapse-body')

			// The control: the padding is on the body, and the open panel holds it.
			expect(getComputedStyle(body).paddingTop).toBe('16px')

			expect(panel().getBoundingClientRect().height).toBe(120 + 32)

			// On the element whose height moves, the padding would hold the panel at
			// 32 px or more, so the open would jump from zero.
			expect(Math.min(...samples.map((sample) => sample.height))).toBeLessThan(32)
		},
	)

	it.each(modes)(
		'clips a %s panel (mount=%s) before its close moves the height',
		async (animate, mount) => {
			renderUI(<Disclosure animate={animate} mount={mount} defaultOpen />)

			const open = panel().getBoundingClientRect().height

			const closing = watch(() => {
				const node = document.querySelector(PANEL)

				return !node || getComputedStyle(node).display === 'none'
			})

			await toggle()

			const steps = moving(await closing, open)

			expect(steps.length).toBeGreaterThan(0)

			expect(steps.filter((sample) => sample.overflow !== 'clip')).toEqual([])
		},
	)
})

describe('the clip of a Collapse panel and the scroll of its content (real Motion)', () => {
	it.each(['fade', 'slide'] as const)(
		'does not scroll a %s panel to an initial scroll target while it closes',
		async (animate) => {
			renderUI(
				<Collapse animate={animate} mount="always" defaultOpen>
					<CollapseTrigger>Toggle</CollapseTrigger>
					<CollapsePanel>
						<div style={{ height: 300 }} />
						<a href="#target" style={{ display: 'block', scrollInitialTarget: 'nearest' }}>
							Target
						</a>
					</CollapsePanel>
				</Collapse>,
			)

			const scrolls: number[] = []

			const closing = sampleMotionFrames(
				() => {
					const node = document.querySelector(PANEL)

					if (!node || getComputedStyle(node).display === 'none') return true

					scrolls.push(node.scrollTop)

					return false
				},
				(finished) => finished,
				{ deadline: budget(5000) },
			)

			await toggle()

			await closing

			expect(scrolls.length).toBeGreaterThan(0)

			// A scroll container would take the target as its initial target, and scroll to it.
			expect(scrolls.filter((scroll) => scroll !== 0)).toEqual([])
		},
	)
})

describe('the clip of a Collapse panel and the margin of its content (real Motion)', () => {
	it.each(modes)(
		'keeps the top margin of the content in a %s panel (mount=%s) that moves',
		async (animate, mount) => {
			const onOpenComplete = vi.fn()

			renderUI(
				<div>
					<Collapse animate={animate} mount={mount} onOpenComplete={onOpenComplete}>
						<CollapseTrigger>Toggle</CollapseTrigger>
						<CollapsePanel>
							<p style={{ marginTop: 16, height: 40 }}>Text</p>
						</CollapsePanel>
					</Collapse>
					<div data-testid="after">After</div>
				</div>,
			)

			const after = screen.getByTestId('after')

			const closed = after.getBoundingClientRect().top

			// The places of the content after the panel on each frame where the panel has no height.
			const shut: number[] = []

			const watchShut = (done: () => boolean) =>
				sampleMotionFrames(
					() => {
						if (done()) return true

						const node = document.querySelector(PANEL)

						if (node && getComputedStyle(node).display !== 'none') {
							if (node.getBoundingClientRect().height < 0.5)
								shut.push(after.getBoundingClientRect().top)
						}

						return false
					},
					(finished) => finished,
					{ deadline: budget(5000) },
				)

			const opening = watchShut(() => onOpenComplete.mock.calls.length > 0)

			await toggle()

			await opening

			const open = after.getBoundingClientRect().top

			// The control: the margin is in the open panel.
			expect(open - closed).toBeGreaterThan(40 + 15)

			const closing = watchShut(() => {
				const node = document.querySelector(PANEL)

				return !node || getComputedStyle(node).display === 'none'
			})

			await toggle()

			await closing

			expect(after.getBoundingClientRect().top).toBe(closed)

			// A panel with no height pushes nothing: the margin moves with the height.
			expect(shut.filter((top) => Math.abs(top - closed) > 0.5)).toEqual([])
		},
	)
})
