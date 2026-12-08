import type { ReactElement } from 'react'
import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Tab, TabList, Tabs } from '../../../components/tabs'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of a travel: whether the mark travels, the ring that it carries, and the outline of the focus. */
type Sample = {
	traveling: boolean
	/** The edges in px from the painted mark to the painted ring that it carries, or `null` with no ring. */
	ring: { left: number; top: number; right: number; bottom: number } | null
	/** The `outline-style` of the focused element. */
	outline: string
	/** The widths in px of the top and the start side of the ring, or `null` with no ring. */
	stroke: [number, number] | null
	/** How many copies of a label that the ink split paints draw an outline. */
	copies: number
}

/** The mark of the document, or `null` while no mark shows. */
function findMark(): HTMLElement | null {
	return document.querySelector<HTMLElement>('[data-slot="mark"]')
}

function readFrame(): Sample {
	const mark = findMark()

	const ring = document.querySelector('[data-slot="mark-ring"]')

	const focused = document.activeElement ?? document.body

	const sample: Sample = {
		traveling: mark?.hasAttribute('data-traveling') ?? false,
		ring: null,
		stroke: null,
		outline: getComputedStyle(focused).outlineStyle,
		copies: [...document.querySelectorAll('[data-slot="mark-ink"]')].filter(
			(copy) => getComputedStyle(copy).outlineStyle !== 'none',
		).length,
	}

	if (mark && ring) {
		const inner = mark.getBoundingClientRect()

		const outer = ring.getBoundingClientRect()

		sample.ring = {
			left: inner.left - outer.left,
			top: inner.top - outer.top,
			right: outer.right - inner.right,
			bottom: outer.bottom - inner.bottom,
		}

		const { borderTopWidth, borderLeftWidth } = getComputedStyle(ring)

		sample.stroke = [Number.parseFloat(borderTopWidth), Number.parseFloat(borderLeftWidth)]
	}

	return sample
}

/** Presses `key`, and gives each frame of the mark until a travel ends. */
async function sampleKey(key: string): Promise<Sample[]> {
	await nextPaint()

	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			samples.push(readFrame())

			return samples
		},
		(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
		{ during: () => userEvent.keyboard(key) },
	)

	return samples
}

/**
 * Real-Motion check of the focus ring that a `Mark` carries. A key that moves
 * the focus and the mark from one item to the next lets the mark carry the
 * ring, so the ring does not arrive first. A focus that came to the item
 * before the mark stays native.
 */
describe('Mark focus ring (real Motion)', () => {
	it.each([
		['a plain root', (node: ReactElement) => node],
		// In development, StrictMode detaches and attaches the ref of the new mark
		// again in its commit, so the mark takes its own handoff.
		['StrictMode', (node: ReactElement) => <StrictMode>{node}</StrictMode>],
	])(
		'carries the ring of an item that an arrow key focuses and selects, under %s',
		async (_, wrap) => {
			renderUI(
				wrap(
					<Segment defaultValue="pending">
						<SegmentControl aria-label="Order status">
							<SegmentItem value="pending">Pending</SegmentItem>
							<SegmentItem value="processing">Processing</SegmentItem>
							<SegmentItem value="completed">Completed and shipped</SegmentItem>
						</SegmentControl>
					</Segment>,
				),
			)

			await userEvent.keyboard('{Tab}')

			expect(screen.getByRole('radio', { name: 'Pending' })).toHaveFocus()

			const samples = await sampleKey('{ArrowRight}')

			expect(screen.getByRole('radio', { name: 'Processing' })).toHaveFocus()

			const travel = samples.filter(({ traveling }) => traveling)

			expect(travel.length).toBeGreaterThan(1)

			// In each frame of the travel, the ring goes with the mark, at the gap
			// and the width of the outline (2 px each). The outline hides, and no
			// copy of the ink split draws a second ring.
			for (const { ring, stroke, outline, copies } of travel) {
				expect(outline).toBe('none')

				expect(copies).toBe(0)

				expect(ring).not.toBeNull()

				// The ring takes no scale, so its stroke stays at the width of the outline.
				expect(stroke).toEqual([2, 2])

				for (const edge of Object.values(ring ?? {})) expect(edge).toBeCloseTo(4, 0)
			}

			// At rest, the outline shows again, and the mark holds no ring.
			expect(samples.at(-1)).toEqual({
				traveling: false,
				ring: null,
				stroke: null,
				outline: 'solid',
				copies: 0,
			})
		},
	)

	it('keeps the native ring of an item that had the focus before the mark', async () => {
		renderUI(
			<Tabs variant="segment" defaultValue="overview">
				<TabList aria-label="View">
					<Tab value="overview">Overview</Tab>
					<Tab value="county">By county</Tab>
				</TabList>
			</Tabs>,
		)

		await userEvent.keyboard('{Tab}')

		// Manual activation: the arrow key moves the focus, and Enter selects.
		await userEvent.keyboard('{ArrowRight}')

		expect(screen.getByRole('tab', { name: 'By county' })).toHaveFocus()

		const samples = await sampleKey('{Enter}')

		expect(samples.filter(({ traveling }) => traveling).length).toBeGreaterThan(1)

		for (const sample of samples) {
			expect(sample.ring).toBeNull()

			expect(sample.outline).toBe('solid')
		}
	})
})
