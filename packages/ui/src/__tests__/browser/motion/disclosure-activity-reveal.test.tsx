import { Activity, type ReactNode, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '../../../components/accordion'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../../components/collapse'
import { Tab, TabContent, TabContents, TabList, Tabs } from '../../../components/tabs'
import { Tree, TreeItem } from '../../../components/tree'
import { act, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/**
 * A disclosure panel that the reader opens after the mount, in a subtree that a
 * hidden `<Activity>` holds. When the Activity shows the subtree again, Motion
 * mounts each element again. Without the keep of the hold, Motion set each
 * value back to `initial`, so the panel went to height 0 and played its open
 * again. A tab panel that became current after the mount faded or slid in
 * again under `mount="active"`, because only a held panel had the keep.
 *
 * Real Motion is necessary: the instant mock removes the motion.
 */
let show: (shown: boolean) => void = () => {}

function Held({ children }: { children: ReactNode }) {
	const [shown, setShown] = useState(true)

	show = setShown

	return <Activity mode={shown ? 'visible' : 'hidden'}>{children}</Activity>
}

/** The value of `read` on each frame after `during`, for 300 ms. */
async function framesAfter<T>(read: () => T, during: () => void): Promise<T[]> {
	const frames: T[] = []

	const end = performance.now() + budget(300)

	const sampled = new Promise<void>((resolve) => {
		const step = () => {
			frames.push(read())

			if (performance.now() < end) requestAnimationFrame(step)
			else resolve()
		}

		requestAnimationFrame(step)
	})

	during()

	await sampled

	return frames
}

/** The height of the element on each frame after `during`, for 300 ms. */
const heightsAfter = (element: () => Element, during: () => void) =>
	framesAfter(() => Math.round(element().getBoundingClientRect().height), during)

/** Waits until the height of the element is `height`. */
async function settles(element: () => Element, height: number) {
	await waitFor(() => expect(Math.round(element().getBoundingClientRect().height)).toBe(height))
}

/** Waits until the open of the element lands, and gives its open height. */
async function settled(element: () => Element): Promise<number> {
	await waitFor(() => expect(getComputedStyle(element()).opacity).toBe('1'))

	await waitFor(() => expect(element().getAnimations().length).toBe(0))

	return Math.round(element().getBoundingClientRect().height)
}

const hideAndShow = async (element: () => Element) => {
	act(() => show(false))

	await waitFor(() => expect(element().checkVisibility()).toBe(false))

	return heightsAfter(element, () => act(() => show(true)))
}

const toggle = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('an open disclosure panel that an Activity shows again (real Motion)', () => {
	it.each(['active', 'lazy', 'always'] as const)(
		'keeps a Collapse panel open under mount=%s',
		async (mount) => {
			renderUI(
				<Held>
					<Collapse mount={mount}>
						<CollapseTrigger>Toggle</CollapseTrigger>
						<CollapsePanel>
							<div style={{ height: 120 }} />
						</CollapsePanel>
					</Collapse>
				</Held>,
			)

			const panel = () => getSlot(document, 'collapse-panel')

			await toggle('Toggle')

			await settles(panel, 120)

			const heights = await hideAndShow(panel)

			expect(heights.filter((height) => height !== 120)).toEqual([])
		},
	)

	it('keeps an Accordion panel open', async () => {
		renderUI(
			<Held>
				<Accordion mount="always">
					<AccordionItem value="one">
						<AccordionTrigger>One</AccordionTrigger>
						<AccordionPanel>
							<div style={{ height: 120 }} />
						</AccordionPanel>
					</AccordionItem>
				</Accordion>
			</Held>,
		)

		const panel = () => getSlot(document, 'accordion-panel')

		await toggle('One')

		const open = await settled(panel)

		const heights = await hideAndShow(panel)

		expect(heights.filter((height) => height !== open)).toEqual([])
	})

	it('keeps a Tree group open', async () => {
		renderUI(
			<Held>
				<Tree aria-label="Files">
					<TreeItem label="src">
						<TreeItem label="a.ts" />
					</TreeItem>
				</Tree>
			</Held>,
		)

		const group = () => getSlot(document, 'tree-group')

		screen.getByRole('treeitem', { name: 'src' }).focus()

		await userEvent.keyboard('{ArrowRight}')

		const open = await settled(group)

		const heights = await hideAndShow(group)

		expect(heights.filter((height) => height !== open)).toEqual([])
	})

	it('keeps a Collapse panel open in a held tab panel', async () => {
		renderUI(
			<Tabs defaultValue="one">
				<TabList aria-label="Views">
					<Tab value="one">One</Tab>
					<Tab value="two">Two</Tab>
				</TabList>
				<TabContents mount="always">
					<TabContent value="one">
						<Collapse>
							<CollapseTrigger>Toggle</CollapseTrigger>
							<CollapsePanel>
								<div style={{ height: 120 }} />
							</CollapsePanel>
						</Collapse>
					</TabContent>
					<TabContent value="two">Two</TabContent>
				</TabContents>
			</Tabs>,
		)

		const panel = () => getSlot(document, 'collapse-panel')

		await toggle('Toggle')

		await settles(panel, 120)

		await userEvent.click(screen.getByRole('tab', { name: 'Two' }))

		await waitFor(() => expect(panel().checkVisibility()).toBe(false))

		const heights = await heightsAfter(panel, () => {
			screen.getByRole('tab', { name: 'One' }).click()
		})

		expect(heights.filter((height) => height !== 120)).toEqual([])
	})

	it.each(['fade', 'slide'] as const)(
		'keeps a tab panel that became current after the mount at rest under animate=%s',
		async (animate) => {
			renderUI(
				<Held>
					<Tabs defaultValue="one">
						<TabList aria-label="Views">
							<Tab value="one">One</Tab>
							<Tab value="two">Two</Tab>
						</TabList>
						<TabContents animate={animate}>
							<TabContent value="one">One</TabContent>
							<TabContent value="two">
								<div style={{ height: 120 }} />
							</TabContent>
						</TabContents>
					</Tabs>
				</Held>,
			)

			const panel = () => getSlot(document, 'tab-content')

			await userEvent.click(screen.getByRole('tab', { name: 'Two' }))

			await waitFor(() =>
				expect(document.querySelectorAll('[data-slot="tab-content"]')).toHaveLength(1),
			)

			await waitFor(() => expect(panel().getAnimations()).toHaveLength(0))

			const left = panel().getBoundingClientRect().left

			act(() => show(false))

			await waitFor(() => expect(panel().checkVisibility()).toBe(false))

			// The opacity and the offset from the rest place on each frame after the show.
			const frames = await framesAfter(
				() =>
					`${getComputedStyle(panel()).opacity}@${Math.round(panel().getBoundingClientRect().left - left)}`,
				() => act(() => show(true)),
			)

			expect(frames.filter((frame) => frame !== '1@0')).toEqual([])
		},
	)
})
