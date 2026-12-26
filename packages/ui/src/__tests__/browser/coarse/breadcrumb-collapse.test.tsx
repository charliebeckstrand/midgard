import { Fragment } from 'react'
import { describe, expect, it } from 'vitest'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbSeparator,
} from '../../../components/breadcrumb'
import { present, renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/** A collapsing trail of `crumbs` in a box `width` pixels wide, away from the edge of the page. */
function renderTrail(crumbs: readonly string[], width: number) {
	const { container } = renderUI(
		<div style={{ width, marginInlineStart: 40 }}>
			<Breadcrumb collapse>
				<BreadcrumbList>
					{crumbs.map((crumb, index) => (
						<Fragment key={crumb}>
							{index > 0 && <BreadcrumbSeparator />}
							<BreadcrumbItem>
								<BreadcrumbLink href={`/${crumb}`} current={index === crumbs.length - 1}>
									{crumb}
								</BreadcrumbLink>
							</BreadcrumbItem>
						</Fragment>
					))}
				</BreadcrumbList>
			</Breadcrumb>
		</div>,
	)

	/** The first element of `slot` in the trail. */
	return (slot: string) =>
		present(container.querySelector<HTMLElement>(`[data-slot=${slot}]`), slot)
}

/** The width of the text of the mark: 0.75em of the font of `element`. */
function textWidth(element: HTMLElement) {
	return Number.parseFloat(getComputedStyle(element).fontSize) * 0.75
}

/**
 * The `…` mark of a collapsing breadcrumb on a coarse pointer. The fine half is
 * `browser/breadcrumb-collapse.test.tsx`.
 */
describe('the mark of a collapsing breadcrumb on a coarse pointer (real browser)', () => {
	it('starts its text at the start of the line, and keeps the 44px floor', () => {
		const part = renderTrail(['Places', 'United States of America', 'Oregon', 'Portland'], 360)

		const list = part('breadcrumb-list').getBoundingClientRect()

		const mark = part('breadcrumb-mark')

		const box = mark.getBoundingClientRect()

		// The first crumb gave way, so its mark is on the line.
		expect(box.top).toBeGreaterThanOrEqual(list.top)

		expect(box.width).toBe(44)

		// The text is at the center of the mark.
		expect(box.left + (box.width - textWidth(mark)) / 2).toBeNear(list.left, HALF_PIXEL)

		// The part of the mark past the start of the line takes a press too.
		const hit = document.elementFromPoint(box.left + 2, box.top + box.height / 2)

		expect(hit?.closest('a')?.getAttribute('href')).toBe('/United States of America')
	})

	it('starts a trail that fits at the start of the line, with room for the mark', () => {
		const part = renderTrail(['UI', 'Oregon'], 360)

		const label = part('breadcrumb-label')

		expect(label.getBoundingClientRect().left).toBeNear(
			part('breadcrumb-list').getBoundingClientRect().left,
			HALF_PIXEL,
		)

		// A label that is narrower than the room takes the room: the mark from the start of its text.
		expect(part('breadcrumb-item').getBoundingClientRect().width).toBeNear(
			(44 + textWidth(label)) / 2,
			HALF_PIXEL,
		)
	})
})
