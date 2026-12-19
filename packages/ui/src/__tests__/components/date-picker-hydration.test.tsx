import { act } from '@testing-library/react'
import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { DatePicker } from '../../components/date-picker'
import { LocaleProvider } from '../../providers/locale'
import { attach } from '../helpers'
import { OTHER_DATE_MARK, hydrate, serverMarkup, writeOtherDateText } from '../helpers/hydrate'

const START = new Date(2025, 5, 15)

const END = new Date(2025, 5, 20)

/** `element` in an `en-US` provider, as a page that renders on a server sets it. */
function inEnglish(element: ReactElement) {
	return <LocaleProvider locale="en-US">{element}</LocaleProvider>
}

/** The trigger of the picker in `container`. */
function trigger(container: Element) {
	return container.querySelector('[data-slot="datepicker-button"]')
}

describe('DatePicker label in the locale of the provider', () => {
	it.each<[string, ReactElement, string]>([
		['a date', <DatePicker key="date" aria-label="Due" value={START} />, '15 jun 2025'],
		[
			'a range',
			<DatePicker key="range" aria-label="Stay" range value={[START, END]} />,
			'15–20 jun 2025',
		],
	])('shows the label of %s in es-ES in the server markup', (_, picker, text) => {
		const server = serverMarkup(
			<LocaleProvider locale="es-ES" dateFormat={{ dateStyle: 'medium' }}>
				{picker}
			</LocaleProvider>,
		)

		expect(trigger(server)?.querySelector('[data-slot="placeholder"]')).toBeNull()

		expect(trigger(server)?.textContent?.replace(/\s/g, ' ')).toContain(text.replace(/\s/g, ' '))
	})

	// A custom span of a relative picker waits for the clock, as its presets do.
	it('holds the label of a custom span in es-ES in a skeleton, so it has the width of the label', () => {
		const server = serverMarkup(
			<LocaleProvider locale="es-ES" dateFormat={{ dateStyle: 'medium' }}>
				<DatePicker aria-label="Visited" relative value={[{ from: START, to: END }]} />
			</LocaleProvider>,
		)

		expect(trigger(server)?.querySelector('[data-slot="placeholder"]')).toHaveTextContent(
			'15–20 jun 2025',
		)
	})
})

// The text of `Intl` comes from the date data of the JavaScript engine, and the
// engine of a browser can write other text than the engine of the server.
describe('DatePicker hydration when the browser writes other date text', () => {
	it.each<[string, ReactElement, string]>([
		['a date', <DatePicker key="date" aria-label="Due" value={START} />, '6/15/2025'],
		[
			'a range',
			<DatePicker key="range" aria-label="Stay" range value={[START, END]} />,
			'6/15/2025 – 6/20/2025',
		],
	])('keeps the label of %s from the server markup, with no mismatch', (_, picker, text) => {
		const element = inEnglish(picker)

		const container = attach(serverMarkup(element))

		expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).toBeNull()

		writeOtherDateText()

		const { onRecoverableError, consoleError } = hydrate(container, element)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(trigger(container)?.textContent?.replace(/\s/g, ' ')).toContain(text.replace(/\s/g, ' '))

		expect(trigger(container)?.textContent).not.toContain(OTHER_DATE_MARK)
	})

	// A picker with no locale waits for the locale of the browser, and a relative
	// picker waits for the clock.
	it.each<[string, ReactElement, string]>([
		[
			'a date with no locale',
			<DatePicker key="date" aria-label="Due" value={START} />,
			'6/15/2025',
		],
		[
			'a range with no locale',
			<DatePicker key="range" aria-label="Stay" range value={[START, END]} />,
			'6/15/2025 – 6/20/2025',
		],
		[
			'a custom span',
			inEnglish(
				<DatePicker key="span" aria-label="Visited" relative value={[{ from: START, to: END }]} />,
			),
			'6/15/2025 – 6/20/2025',
		],
		[
			'a custom span as a summary',
			inEnglish(
				<DatePicker
					key="summary"
					aria-label="Visited"
					relative={{ chips: false }}
					value={[{ from: START, to: END }]}
				/>,
			),
			'6/15/2025 – 6/20/2025',
		],
	])(
		'puts a skeleton of %s in the server markup, and hydrates it with no mismatch',
		(_, element, text) => {
			const container = attach(serverMarkup(element))

			expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).toHaveTextContent(text)

			writeOtherDateText()

			const { onRecoverableError, consoleError } = hydrate(container, element)

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).toBeNull()

			expect(trigger(container)?.textContent?.replace(/\s/g, ' ')).toContain(
				`${text}${OTHER_DATE_MARK}`.replace(/\s/g, ' '),
			)
		},
	)

	it('writes a pinned format in the server markup with no locale, with no skeleton', () => {
		const element = <DatePicker aria-label="Due" format="MM/DD/YYYY" value={START} />

		const container = attach(serverMarkup(element))

		expect(trigger(container)).toHaveTextContent('06/15/2025')

		expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).toBeNull()
	})
})

/** Text that a server wrote for the days of `START` and `END`, as `formatDateText` gives it. */
const START_TEXT = { at: '2025-06-15T00:00:00.000Z', locale: 'en-US', text: 'Server Jun 15' }

const SPAN_TEXT = {
	at: '2025-06-15T00:00:00.000Z',
	to: '2025-06-20T00:00:00.000Z',
	locale: 'en-US',
	text: 'Server Jun 15 – 20',
}

const NEXT = new Date(2025, 6, 1)

describe('DatePicker with the date text of the server', () => {
	it.each<[string, (value: Date) => ReactElement, string]>([
		[
			'a date',
			(value) => <DatePicker aria-label="Due" value={value} dateText={START_TEXT} />,
			'Server Jun 15',
		],
		[
			'a range',
			(value) => <DatePicker aria-label="Stay" range value={[value, END]} dateText={SPAN_TEXT} />,
			'Server Jun 15 – 20',
		],
		[
			'a custom span',
			(value) => (
				<DatePicker
					aria-label="Visited"
					relative
					value={[{ from: value, to: END }]}
					dateText={[SPAN_TEXT]}
				/>
			),
			'Server Jun 15 – 20',
		],
	])(
		'shows the text of %s from the server markup, and the text of the browser for a new value',
		(_, picker, text) => {
			const element = inEnglish(picker(START))

			const container = attach(serverMarkup(element))

			expect(trigger(container)).toHaveTextContent(text)

			expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).toBeNull()

			writeOtherDateText()

			const { onRecoverableError, consoleError, root } = hydrate(container, element)

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			expect(trigger(container)).toHaveTextContent(text)

			expect(trigger(container)?.textContent).not.toContain(OTHER_DATE_MARK)

			act(() => root.render(inEnglish(picker(NEXT))))

			expect(trigger(container)?.textContent).not.toContain(text)

			expect(trigger(container)?.textContent).toContain(OTHER_DATE_MARK)
		},
	)

	it('writes its own label of a range with the same start and another end', () => {
		const element = inEnglish(
			<DatePicker aria-label="Stay" range value={[START, NEXT]} dateText={SPAN_TEXT} />,
		)

		const container = attach(serverMarkup(element))

		expect(trigger(container)?.textContent?.replace(/\s/g, ' ')).toContain('6/15/2025 – 7/1/2025')
	})

	it('gives each custom span the text of its own days', () => {
		const other = { ...SPAN_TEXT, to: '2025-07-01T00:00:00.000Z', text: 'Server Jun 15 – Jul 1' }

		const element = inEnglish(
			<DatePicker
				aria-label="Visited"
				relative={{ multiple: true }}
				value={[
					{ from: START, to: NEXT },
					{ from: START, to: END },
				]}
				dateText={[SPAN_TEXT, other]}
			/>,
		)

		const chips = [
			...(trigger(attach(serverMarkup(element)))?.querySelectorAll('[data-slot="badge"]') ?? []),
		]

		expect(chips.map((chip) => chip.textContent)).toEqual([other.text, SPAN_TEXT.text])
	})

	it('writes its own label when the text names another day', () => {
		const element = inEnglish(
			<DatePicker
				aria-label="Due"
				value={START}
				dateText={{ ...START_TEXT, at: '2025-06-16T00:00:00.000Z' }}
			/>,
		)

		const container = attach(serverMarkup(element))

		expect(trigger(container)).toHaveTextContent('6/15/2025')

		expect(trigger(container)?.textContent).not.toContain('Server')
	})

	it('writes its own label when the text is in another locale', () => {
		const element = inEnglish(
			<DatePicker aria-label="Due" value={START} dateText={{ ...START_TEXT, locale: 'de' }} />,
		)

		const container = attach(serverMarkup(element))

		expect(trigger(container)).toHaveTextContent('6/15/2025')

		expect(trigger(container)?.textContent).not.toContain('Server')
	})

	it('keeps the skeleton with no locale, as the browser reads the default of its runtime', () => {
		const container = attach(
			serverMarkup(<DatePicker aria-label="Due" value={START} dateText={START_TEXT} />),
		)

		expect(trigger(container)?.textContent).not.toContain('Server')

		expect(trigger(container)?.querySelector('[data-slot="placeholder"]')).not.toBeNull()
	})

	it('writes the label in the browser after the reader picks another locale', () => {
		const picker = <DatePicker aria-label="Due" value={START} dateText={START_TEXT} />

		const container = attach(serverMarkup(inEnglish(picker)))

		const { root } = hydrate(container, inEnglish(picker))

		act(() => root.render(<LocaleProvider locale="de">{picker}</LocaleProvider>))

		expect(trigger(container)).toHaveTextContent('15.6.2025')
	})
})
