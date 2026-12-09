import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { Calendar } from '../../../components/calendar'
import { DatePicker } from '../../../components/date-picker'
import { DateTime } from '../../../components/date-time'
import { LocaleProvider } from '../../../providers/locale'
import { attach, renderUI } from '../../helpers'
import { PIXEL } from '../../helpers/geometry/tolerance'
import { serverMarkup } from '../../helpers/hydrate'

/**
 * The server markup of a Calendar, a DatePicker, and a DateTime holds a
 * skeleton of each date label of `Intl`, which waits for hydration. The
 * skeleton holds the label in the locale as text that does not show. Thus the
 * header, the weekday row, the trigger, and the time keep their boxes when the
 * labels replace the skeletons (CONVENTIONS §3.13).
 */
const START = new Date(2026, 5, 15)

const cases: { name: string; element: ReactElement; selectors: string[]; locale?: string }[] = [
	{
		name: 'Calendar',
		element: <Calendar value={START} />,
		selectors: [
			'[data-slot="calendar"]',
			'[data-slot="calendar-header"] button[data-index="1"]',
			'[aria-hidden="true"]',
		],
	},
	{
		// The month label `junio de 2026` is wider than the English `June 2026`.
		name: 'Calendar in es-ES',
		element: <Calendar value={START} />,
		selectors: ['[data-slot="calendar-header"] button[data-index="1"]'],
		locale: 'es-ES',
	},
	{
		name: 'DateTime in es-ES',
		element: (
			<DateTime value="2026-06-15T12:00:00Z" format={{ dateStyle: 'full', timeZone: 'UTC' }} />
		),
		selectors: ['time'],
		locale: 'es-ES',
	},
	{
		name: 'DatePicker',
		element: <DatePicker aria-label="Due" value={START} />,
		selectors: ['[data-slot="datepicker-button"]'],
	},
	{
		name: 'DatePicker range',
		element: <DatePicker aria-label="Stay" range value={[START, new Date(2026, 5, 20)]} />,
		selectors: ['[data-slot="datepicker-button"]'],
	},
]

/** The width and the height of the first node of each selector in `container`. */
function boxes(container: HTMLElement, selectors: string[]) {
	return selectors.map((selector) => {
		const box = container.querySelector(selector)?.getBoundingClientRect()

		return box ? [Math.round(box.width), Math.round(box.height)] : null
	})
}

describe('skeleton of a date label (real browser)', () => {
	it.each(cases)(
		'$name keeps the boxes of its labels in the server markup',
		({ element, selectors, locale = 'en-US' }) => {
			const page = <LocaleProvider locale={locale}>{element}</LocaleProvider>

			const server = attach(serverMarkup(page))

			expect(server.querySelector('[data-slot="placeholder"]')).not.toBeNull()

			const settled = renderUI(page)

			expect(settled.container.querySelector('[data-slot="placeholder"]')).toBeNull()

			const shown = boxes(settled.container, selectors)

			expect(shown).not.toContain(null)

			expect(boxes(server, selectors)).toEqual(shown)
		},
	)
})

/** The width of the text of `node`. */
function textWidth(node: Element): number {
	const range = document.createRange()

	range.selectNodeContents(node)

	return range.getBoundingClientRect().width
}

describe('skeleton of a DatePicker label in another locale (real browser)', () => {
	// The trigger fills its container, so its box does not show the width of the
	// label. The skeleton bar must have the width of the text that replaces it:
	// `15–20 jun 2026` is much shorter than the English `Jun 15 – 20, 2026`.
	// The numeric default writes the same characters in both locales, so the
	// provider sets a medium date.
	it.each([
		['a date', <DatePicker key="date" aria-label="Due" value={START} />],
		[
			'a range',
			<DatePicker key="range" aria-label="Stay" range value={[START, new Date(2026, 5, 20)]} />,
		],
	])('gives the skeleton of %s the width of the label in es-ES', (_, element) => {
		const page = (
			<LocaleProvider locale="es-ES" dateFormat={{ dateStyle: 'medium' }}>
				{element}
			</LocaleProvider>
		)

		const server = attach(serverMarkup(page))

		const skeleton = server.querySelector('[data-slot="placeholder"]')

		if (!skeleton) throw new Error('expected a skeleton')

		const settled = renderUI(page)

		// The span that holds the label after the mount.
		const label = [...settled.container.querySelectorAll('span')].find(
			(span) => span.childElementCount === 0 && span.textContent === skeleton.textContent,
		)

		if (!label) throw new Error('expected the label of the skeleton')

		expect(textWidth(label)).toBeNear(textWidth(skeleton), PIXEL)
	})
})
