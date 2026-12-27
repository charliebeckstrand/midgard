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

const CRUMBS = ['Places', 'United States of America', 'Oregon', 'Portland']

/** A collapsing trail of `crumbs` in a box 360 pixels wide, away from the edge of the page. */
function renderTrail(
	crumbs: readonly string[],
	{ dir, density }: { dir?: 'ltr' | 'rtl'; density?: 'md' | 'xl' } = {},
) {
	const { container } = renderUI(
		<div dir={dir} data-density={density} style={{ width: 360, marginInlineStart: 40 }}>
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

/**
 * The `…` mark of a collapsing breadcrumb on a coarse pointer. The fine half is
 * `browser/breadcrumb-collapse.test.tsx`.
 */
describe('the mark of a collapsing breadcrumb on a coarse pointer (real browser)', () => {
	it.each([
		{ dir: 'ltr', start: 'left' },
		{ dir: 'rtl', start: 'right' },
	] as const)(
		'starts at the start of the line, and keeps the 44px floor ($dir)',
		({ dir, start }) => {
			const part = renderTrail(CRUMBS, { dir })

			const list = part('breadcrumb-list').getBoundingClientRect()

			const mark = part('breadcrumb-mark')

			const box = mark.getBoundingClientRect()

			// The first crumb gave way, so its mark is on the line.
			expect(box.top).toBeGreaterThanOrEqual(list.top)

			expect(box[start]).toBeNear(list[start], HALF_PIXEL)

			// The hit area goes past the two ends of the mark, 22px from its center, and it
			// is as high as the mark.
			const hits = (y: number) =>
				[-23, -21, 21, 23].map((offset) =>
					document
						.elementFromPoint(box.left + box.width / 2 + offset, y)
						?.closest('a')
						?.getAttribute('href'),
				)

			const link = '/United States of America'

			expect(hits(box.top + 1)).toEqual([undefined, link, link, undefined])

			expect(hits(box.bottom - 1)).toEqual([undefined, link, link, undefined])
		},
	)

	it.each(['md', 'xl'] as const)(
		'keeps one gap on each side of the separator after the mark (%s)',
		(density) => {
			const part = renderTrail(CRUMBS, { density })

			const list = part('breadcrumb-list')

			const line = list.getBoundingClientRect()

			/** The box of the first element of `selector` on the line of the trail. */
			const firstOnLine = (selector: string) => {
				const element = Array.from(list.querySelectorAll(selector)).find((candidate) => {
					const box = candidate.getBoundingClientRect()

					return box.top >= line.top && box.bottom <= line.bottom
				})

				return present(element, selector).getBoundingClientRect()
			}

			const mark = firstOnLine('[data-slot=breadcrumb-mark]')

			// The text of the mark is 0.75em wide, at the center of the mark.
			const textEnd =
				mark.left + mark.width / 2 + Number.parseFloat(getComputedStyle(list).fontSize) * 0.375

			const separator = firstOnLine('[data-slot=breadcrumb-separator] svg')

			const label = firstOnLine('[data-slot=breadcrumb-label]')

			expect(separator.left - textEnd).toBeNear(label.left - separator.right, HALF_PIXEL)
		},
	)

	it('starts a trail that fits at the start of the line, with no room for the mark', () => {
		const part = renderTrail(['UI', 'Oregon'])

		const label = part('breadcrumb-label').getBoundingClientRect()

		expect(label.left).toBeNear(part('breadcrumb-list').getBoundingClientRect().left, HALF_PIXEL)

		// A short first crumb is as wide as its label, so the separator follows it.
		expect(part('breadcrumb-item').getBoundingClientRect().width).toBeNear(label.width, HALF_PIXEL)
	})
})
