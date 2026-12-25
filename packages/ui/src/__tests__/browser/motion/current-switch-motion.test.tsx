import { describe, expect, it } from 'vitest'
import { Tab, TabContent, TabContents, TabList, Tabs } from '../../../components/tabs'
import { renderUI, screen, waitFor } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { sampleUntil } from '../helpers/sample'
import { budget } from '../helpers/wall-clock'

/**
 * Real-Motion check of a tab switch under a fading container. The other suites
 * mock `motion/react`, and the mock moves nothing. These cases read the two
 * panels on each frame of a switch, under `fade`, under `slide`, and with no
 * `animate`.
 */
describe('CurrentContents switch (real Motion)', () => {
	const getPanel = (testId: string) =>
		document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.parentElement ?? null

	const opacity = (panel: Element | null) => (panel ? Number(getComputedStyle(panel).opacity) : 0)

	/** Whether the outgoing panel is gone and the incoming panel shows in full. */
	const landed = ([incoming, outgoing]: (HTMLElement | null)[]) =>
		!outgoing && opacity(incoming ?? null) >= 1

	function renderTabs(animate?: 'fade' | 'slide') {
		renderUI(
			<Tabs defaultValue="a">
				<TabList aria-label="Sections">
					<Tab value="a">A</Tab>
					<Tab value="b">B</Tab>
					<Tab value="c">C</Tab>
				</TabList>
				<TabContents animate={animate}>
					<TabContent value="a">
						<div data-testid="a">A</div>
					</TabContent>
					<TabContent value="b">
						<div data-testid="b">B</div>
					</TabContent>
					<TabContent value="c">
						<div data-testid="c">C</div>
					</TabContent>
				</TabContents>
			</Tabs>,
		)
	}

	/** Clicks a tab and records each panel on each frame until the switch lands. */
	async function switchTo(index: number, incoming: string, outgoing: string) {
		const tab = document.querySelectorAll<HTMLElement>('[role="tab"]')[index]

		if (!tab) throw new Error(`tab ${index} did not render`)

		const frames: {
			incoming: DOMRect | null
			outgoing: DOMRect | null
			shown: number
			// Both panels show at once.
			both: boolean
		}[] = []

		await sampleMotionFrames(
			() => {
				const panels = [getPanel(incoming), getPanel(outgoing)]

				const opacities = panels.map(opacity)

				frames.push({
					incoming: panels[0]?.getBoundingClientRect() ?? null,
					outgoing: panels[1]?.getBoundingClientRect() ?? null,
					shown: Math.max(...opacities),
					both: opacities.every((value) => value > 0),
				})

				return panels
			},
			landed,
			{ during: async () => tab.click(), deadline: budget(5000) },
		)

		return frames
	}

	it('swaps the panels at once by default', async () => {
		renderTabs()

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		const frames = await switchTo(1, 'b', 'a')

		const switched = frames.filter((sample) => sample.incoming)

		expect(switched.length).toBeGreaterThan(0)

		expect(switched.filter((sample) => sample.outgoing || sample.shown < 1)).toEqual([])
	})

	it('fades the outgoing panel out, then the incoming panel in, with no double image', async () => {
		renderTabs('fade')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		const outgoing: number[] = []

		const tab = document.querySelectorAll<HTMLElement>('[role="tab"]')[1]

		if (!tab) throw new Error('tab 1 did not render')

		const doubled: number[][] = []

		await sampleMotionFrames(
			() => {
				const panels = [getPanel('b'), getPanel('a')]

				const [incoming = 0, leaving = 0] = panels.map(opacity)

				outgoing.push(leaving)

				if (incoming > 0.25 && leaving > 0.25) doubled.push([leaving, incoming])

				return panels
			},
			landed,
			{ during: async () => tab.click(), deadline: budget(5000) },
		)

		// Before, the outgoing panel went at once, with no fade-out.
		expect(outgoing.some((opacity) => opacity > 0 && opacity < 1)).toBe(true)

		// The incoming panel fades in only as the outgoing panel nears transparent.
		expect(doubled).toEqual([])
	})

	it('slides the two panels side by side and never shows an empty box', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		const frames = await switchTo(1, 'b', 'a')

		// Before the fix, the outgoing panel went at once and the incoming panel
		// waited a frame at opacity 0, so the box showed nothing.
		expect(frames.filter((sample) => sample.shown === 0)).toEqual([])

		// The two panels never show over each other, so no double image shows.
		expect(
			frames.filter(
				(sample) =>
					sample.both &&
					sample.incoming &&
					sample.outgoing &&
					sample.incoming.left < sample.outgoing.right,
			),
		).toEqual([])

		// The incoming panel comes from the trailing side, toward which tab B lies.
		expect(
			frames.some(
				(sample) =>
					sample.incoming && sample.outgoing && sample.incoming.left > sample.outgoing.left,
			),
		).toBe(true)
	})

	it('slides back from the leading side', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		await switchTo(1, 'b', 'a')

		const frames = await switchTo(0, 'a', 'b')

		expect(frames.filter((sample) => sample.shown === 0)).toEqual([])

		expect(
			frames.some(
				(sample) =>
					sample.incoming && sample.outgoing && sample.incoming.right < sample.outgoing.left + 0.5,
			),
		).toBe(true)

		// At rest the panel takes no transform, so it is no containing block.
		await waitFor(() => expect(getComputedStyle(getPanel('a') as Element).transform).toBe('none'))
	})

	/** The inline offset of a panel from the box, or `null` when the panel is not in the page. */
	const offset = (testId: string) => {
		const box = document.querySelector('[data-slot="tab-contents"]')

		const panel = getPanel(testId)

		return box && panel
			? panel.getBoundingClientRect().left - box.getBoundingClientRect().left
			: null
	}

	/** Clicks a tab, and waits until the outgoing panel is a part of the way out. */
	async function leaveFor(tab: string, outgoing: string) {
		// A click in the page: a round trip of the driver can take longer than the exit.
		screen.getByRole<HTMLElement>('tab', { name: tab }).click()

		await sampleUntil(
			() => Math.abs(offset(outgoing) ?? 0),
			(distance) => distance > 20,
			{ deadline: budget(5000) },
		)
	}

	it('slides the first panel in from the trailing side when no panel showed before', async () => {
		const tabs = (value: string | null) => (
			<Tabs value={value}>
				<TabContents animate="slide">
					<TabContent value="a">
						<div data-testid="a">A</div>
					</TabContent>
				</TabContents>
			</Tabs>
		)

		const { rerender } = renderUI(tabs(null))

		expect(getPanel('a')).toBeNull()

		rerender(tabs('a'))

		// The commit puts the panel at its waiting place, and no frame ran yet.
		expect(offset('a')).toBeGreaterThan(0)
	})

	it('turns a panel back from the place it got to when a switch reverses', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		const width = document.querySelector('[data-slot="tab-contents"]')?.clientWidth ?? 0

		await leaveFor('B', 'a')

		const offsets: number[] = []

		screen.getByRole<HTMLElement>('tab', { name: 'A' }).click()

		await sampleUntil(
			() => {
				offsets.push(offset('a') ?? Number.NaN)

				return getPanel('b')
			},
			(outgoing) => outgoing === null,
			{ deadline: budget(5000) },
		)

		// The panel did not jump to its waiting place beside the box.
		expect(Math.min(...offsets)).toBeGreaterThan(-width + 1)
	})

	it('goes on with the exit of a panel that comes back for less than one frame', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		await leaveFor('B', 'a')

		const tabs = ['A', 'B'].map((name) => screen.getByRole<HTMLElement>('tab', { name }))

		// React commits each click in a microtask, and no frame runs between the
		// two. The entrance of A thus does not start.
		for (const tab of tabs) {
			tab.click()

			await Promise.resolve()

			expect(tab).toHaveAttribute('aria-selected', 'true')
		}

		expect(offset('a')).toBeLessThan(0)

		await waitFor(() => expect(getPanel('a')).toBeNull())
	})

	it('keeps the side of a panel that slides out when a later switch goes the other way', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		await switchTo(1, 'b', 'a')

		await leaveFor('C', 'b')

		const offsets: number[] = []

		screen.getByRole<HTMLElement>('tab', { name: 'A' }).click()

		await sampleUntil(
			() => {
				const at = offset('b')

				if (at !== null) offsets.push(at)

				return at
			},
			(at) => at === null,
			{ deadline: budget(5000) },
		)

		// Panel B left toward the leading side, and did not cross the box.
		expect(Math.max(...offsets)).toBeLessThan(0)
	})

	it('settles the incoming panel without a jump to its rest and back', async () => {
		renderTabs('slide')

		await waitFor(() => expect(getPanel('a')).not.toBeNull())

		const tab = document.querySelectorAll<HTMLElement>('[role="tab"]')[1]

		if (!tab) throw new Error('tab 1 did not render')

		const box = document.querySelector('[data-slot="tab-contents"]')

		if (!box) throw new Error('the tab contents did not render')

		tab.click()

		// The slide is an animation of the browser. The case seeks it through its
		// whole curve, so the offsets do not depend on when each frame falls.
		const slide = await sampleUntil(
			() =>
				getPanel('b')
					?.getAnimations()
					.find((animation) =>
						(animation.effect as KeyframeEffect | null)
							?.getKeyframes()
							.some((keyframe) => 'transform' in keyframe),
					),
			(animation) => animation !== undefined,
			{ deadline: budget(5000) },
		)

		const panel = getPanel('b')

		if (!slide || !panel) throw new Error('the incoming panel did not slide')

		slide.pause()

		const end = Number(slide.effect?.getComputedTiming().endTime)

		const rest = box.getBoundingClientRect().left

		const offsets: number[] = []

		for (let time = 0; time <= end; time += 0.5) {
			slide.currentTime = time

			offsets.push(panel.getBoundingClientRect().left - rest)
		}

		slide.finish()

		// The panel comes from the trailing side, and the spring takes it a little
		// past its rest. The offset is at rest once as it passes, so the landing
		// starts at the first offset at rest after the pass.
		const past = offsets.findIndex((offset) => offset < -0.1)

		const first = offsets.findIndex((offset, index) => index > past && Math.abs(offset) < 0.01)

		// The offsets after the first offset at rest.
		const landed = first === -1 ? [] : offsets.slice(first)

		// Before the fix, the spring curve went to the rest at the top of its
		// overshoot and then went back past it, about 0.4% of the slide.
		expect(landed.filter((offset) => Math.abs(offset) > 0.1)).toEqual([])
	})
})
