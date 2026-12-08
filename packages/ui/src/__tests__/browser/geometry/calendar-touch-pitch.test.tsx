import { describe, expect, it } from 'vitest'
import { Calendar, CalendarSkeleton } from '../../../components/calendar'
import { scale } from '../../../recipes/kata/calendar'
import { Box } from '../../../structure/box'
import { attach, getSlot, present, renderUI } from '../../helpers'
import { serverMarkup } from '../../helpers/hydrate'

/**
 * The days of a calendar on a fine pointer, and in a density scope. The page has
 * a mouse. `coarse/calendar-touch-pitch.test.tsx` holds the touch pitch of the
 * days on a coarse pointer.
 */

/** The coarse floor of `TouchTarget` and of the touch pitch, in px. */
const FLOOR = 44

/** A month that spans six weeks, the tallest month a calendar draws. */
const MONTH = new Date(2026, 4, 15)

/** A month that spans five weeks in `en-US`, as most months do: June 2026 starts on a Monday. */
const FIVE_WEEK_MONTH = new Date(2026, 5, 15)

/** A month that spans four weeks in `en-US`: February 2026 starts on a Sunday. */
const SHORT_MONTH = new Date(2026, 1, 15)

/** The first listbox in `root`. */
function listbox(root: HTMLElement) {
	return present(root.querySelector('[role="listbox"]'), 'the listbox')
}

/** Each option of the first listbox in `root`. */
function options(root: HTMLElement) {
	return [...present(root.querySelector('[role="listbox"]'), 'the listbox').children].filter(
		(child): child is HTMLElement => child.getAttribute('role') === 'option',
	)
}

describe('the days of Calendar on a fine pointer and in a scope', () => {
	it.each([
		['xs', 'sm'],
		['xl', 'lg'],
	] as const)('renders at the inner step in an %s scope', (outer, inner) => {
		const nested = getSlot(
			renderUI(
				<Box density={outer}>
					<Calendar defaultValue={MONTH} />
				</Box>,
			).container,
			'calendar',
		)

		const own = getSlot(
			renderUI(<Calendar size={inner} defaultValue={MONTH} />).container,
			'calendar',
		)

		expect(nested.getAttribute('data-density')).toBe(inner)

		const a = nested.getBoundingClientRect()

		const b = own.getBoundingClientRect()

		expect([a.width, a.height]).toEqual([b.width, b.height])
	})

	it('keeps the skeleton the box of a five-week month in an xs scope', () => {
		const real = getSlot(
			renderUI(
				<Box density="xs">
					<Calendar defaultValue={FIVE_WEEK_MONTH} />
				</Box>,
			).container,
			'calendar',
		)

		const skeleton = present(
			renderUI(
				<Box density="xs">
					<CalendarSkeleton />
				</Box>,
			).container.firstElementChild?.firstElementChild,
			'the skeleton',
		)

		const a = real.getBoundingClientRect()

		const b = skeleton.getBoundingClientRect()

		expect([b.width, b.height]).toEqual([a.width, a.height])
	})

	it('keeps the size of each day on a fine pointer', () => {
		const [day] = options(renderUI(<Calendar size="md" defaultValue={MONTH} />).container)

		expect(present(day, 'a day').getBoundingClientRect().width).toBeLessThan(FLOOR - 0.5)
	})

	it.each(scale)('gives the day grid one row for each week of the month at %s', (size) => {
		const tall = getSlot(
			renderUI(<Calendar size={size} defaultValue={MONTH} />).container,
			'calendar',
		)

		const short = getSlot(
			renderUI(<Calendar size={size} defaultValue={SHORT_MONTH} />).container,
			'calendar',
		)

		expect(options(short)).toHaveLength(28)

		const a = listbox(tall).getBoundingClientRect()

		const b = listbox(short).getBoundingClientRect()

		expect(b.width).toBe(a.width)

		// Six weeks against four weeks: the rows have one height.
		expect(a.height * 4).toBe(b.height * 6)
	})

	it('gives the empty grid of the server markup the box of a five-week month', () => {
		// With no seed date, the server renders no month, so the grid has no days.
		const server = attach(serverMarkup(<Calendar locale="en-US" />))

		const month = renderUI(<Calendar locale="en-US" defaultValue={FIVE_WEEK_MONTH} />).container

		expect(listbox(server).children).toHaveLength(0)

		const a = listbox(server).getBoundingClientRect()

		const b = listbox(month).getBoundingClientRect()

		expect([a.width, a.height]).toEqual([b.width, b.height])
	})
})
