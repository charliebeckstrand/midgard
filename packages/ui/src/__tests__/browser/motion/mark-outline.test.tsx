import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { cn } from '../../../core/cn'
import { Mark, MarkScope } from '../../../primitives/mark'
import { travel } from '../../../recipes/kiso/kasane/travel'
import { ring } from '../../../recipes/kiso/sen/ring'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame of a travel: whether the mark travels, its outline, and the box that paints the outline. */
type Sample = {
	traveling: boolean
	/** The `outline-style` of the mark. */
	outline: string
	/** The edges in px from the painted mark to the outer edge of the box, or `null` with no box. */
	edges: number[] | null
	/** The widths in px of the four sides of the stroke of the box, or `null` with no box. */
	stroke: number[] | null
	/** The `z-index` of the box, or `null` with no box. */
	layer: string | null
}

function readFrame(): Sample {
	const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

	const box = document.querySelector<HTMLElement>('[data-slot="mark-outline"]')

	const sample: Sample = {
		traveling: mark?.hasAttribute('data-traveling') ?? false,
		outline: mark ? getComputedStyle(mark).outlineStyle : 'none',
		edges: null,
		stroke: null,
		layer: null,
	}

	if (mark && box) {
		const inner = mark.getBoundingClientRect()

		const outer = box.getBoundingClientRect()

		sample.edges = [
			inner.left - outer.left,
			inner.top - outer.top,
			outer.right - inner.right,
			outer.bottom - inner.bottom,
		]

		const style = getComputedStyle(box)

		sample.layer = style.zIndex

		sample.stroke = [
			style.borderTopWidth,
			style.borderRightWidth,
			style.borderBottomWidth,
			style.borderLeftWidth,
		].map(Number.parseFloat)
	}

	return sample
}

/**
 * Two items of a row, 40 px and 160 px wide. The mark of the current item has
 * the 2 px outline with a 2 px gap of a mark on an image (`sen.ring.gap`), and
 * it goes over the items that it crosses while it travels (`travel.over`).
 */
function Row() {
	const [current, setCurrent] = useState(0)

	return (
		<MarkScope orientation="horizontal">
			<div style={{ display: 'flex', gap: 40, padding: 20 }}>
				{[40, 160].map((width, index) => (
					<button
						key={width}
						type="button"
						onClick={() => setCurrent(index)}
						style={{ position: 'relative', width, height: 32 }}
					>
						{index === 0 ? 'Short' : 'Long'}
						{current === index && <Mark className={cn(ring.gap, 'outline-white', travel.over)} />}
					</button>
				))}
			</div>
		</MarkScope>
	)
}

/**
 * Real-Motion check of the outline of a `Mark` that travels
 * (`holdOutline`). The mark moves with a scale, so its own outline would
 * scale on each axis. A box with no scale paints the outline in each frame.
 */
describe('Mark outline (real Motion)', () => {
	it('keeps the width and the gap of the outline of a mark that travels with a scale', async () => {
		renderUI(<Row />)

		await nextPaint()

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				samples.push(readFrame())

				return samples
			},
			(read) => read.some(({ traveling }) => traveling) && read.at(-1)?.traveling === false,
			{ during: () => userEvent.click(screen.getByRole('button', { name: 'Long' })) },
		)

		const travel = samples.filter(({ traveling }) => traveling)

		expect(travel.length).toBeGreaterThan(1)

		// In each frame, the outline of the mark hides, and the box paints a 2 px
		// stroke 4 px past each edge of the mark: the gap and the width.
		for (const { outline, edges, stroke, layer } of travel) {
			expect(outline).toBe('none')

			// The box goes over the items, as the mark does while it travels.
			expect(layer).toBe('1')

			expect(stroke).toEqual([2, 2, 2, 2])

			for (const edge of edges ?? [Number.NaN]) expect(edge).toBeCloseTo(4, 0)
		}

		// At rest, the outline of the mark shows again, and the box is gone.
		expect(samples.at(-1)).toEqual({
			traveling: false,
			outline: 'solid',
			edges: null,
			stroke: null,
			layer: null,
		})
	})
})
