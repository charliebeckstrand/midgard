'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { Collapse, CollapsePanel } from 'ui/collapse'
import { useResizeObserver } from 'ui/hooks'
import { Divider } from 'ui/structure/divider'
import type { RowSpread } from '../../utilities/fitting-rows'
import { spreadRows } from '../../utilities/fitting-rows'
import type { FactListProps } from './fact-list'
import { FactList } from './fact-list'
import { MoreToggle } from './more-toggle'

/** The height of the button and of the gap over it in `rem`, which is `--spacing(10)`. */
const BUTTON = 2.5

/** The largest change of the space that is only the rounding of the browser, in pixels. */
const ROUNDING = 0.02

/** The height of a fact, without the space and the divider that set it apart from the others. */
function factHeight(term: Element): number {
	const details = term.nextElementSibling ?? term

	const first = getComputedStyle(term)

	const second = getComputedStyle(details)

	// The two cells of a row have its height. Stars that are under their term have a row of their own.
	const isStacked = (details as HTMLElement).offsetTop > (term as HTMLElement).offsetTop

	const height =
		Number.parseFloat(first.height) + (isStacked ? Number.parseFloat(second.height) : 0)

	return (
		height -
		Number.parseFloat(first.borderTopWidth) -
		Number.parseFloat(first.paddingTop) -
		Number.parseFloat(second.paddingBottom)
	)
}

/**
 * The facts beside the cover, which start and end with it. Equal gaps take the
 * room between them. When they do not fit with small gaps, "Show more" has the
 * last line, and it opens the others under them.
 *
 * The cover is a square as wide as this column, so its height is the width of the box.
 */
export function CoverFacts({ facts, shortTerms }: Omit<FactListProps, 'pad' | 'square'>) {
	const box = useRef<HTMLDivElement>(null)

	const [spread, setSpread] = useState<RowSpread>({ count: facts.length })

	const measure = () => {
		if (!box.current) return

		const button = BUTTON * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)

		const room = Number.parseFloat(getComputedStyle(box.current).width)

		const next = spreadRows(
			Array.from(box.current.querySelectorAll('dt'), factHeight),
			room,
			button,
		)

		setSpread((prev) =>
			prev.count === next.count && Math.abs((prev.pad ?? 0) - (next.pad ?? 0)) < ROUNDING
				? prev
				: next,
		)
	}

	useLayoutEffect(measure)

	useResizeObserver(box, measure)

	const { count, pad } = spread

	const others = facts.slice(count)

	const list = { shortTerms, pad }

	return (
		<Collapse>
			<div ref={box} className="relative">
				<FactList facts={facts.slice(0, count)} {...list} />

				{/* The facts that do not fit keep their height here for the next measure. */}
				{others.length > 0 && (
					<div className="invisible absolute inset-x-0 h-0 overflow-clip">
						<FactList facts={others} {...list} />
					</div>
				)}
			</div>

			{others.length > 0 && (
				<>
					<CollapsePanel>
						<Divider style={{ marginBlock: pad }} />

						<FactList facts={others} {...list} />
					</CollapsePanel>

					<MoreToggle className="mt-4" />
				</>
			)}
		</Collapse>
	)
}
