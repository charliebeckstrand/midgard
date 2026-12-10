import { describe, expect, vi } from 'vitest'
import { TimeAgo } from '../../components/time-ago'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/tooltip'
import { LocaleProvider } from '../../providers/locale'
import { formatTimeAgoText } from '../../server/time-ago-text'
import { act, bySlot, fireEvent, getSlot, renderUI } from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'
import { hydrateServerRender, serverMarkup } from '../helpers/hydrate'

const SECOND = 1000

const MINUTE = 60 * SECOND

const HOUR = 60 * MINUTE

const DAY = 24 * HOUR

describe('TimeAgo', () => {
	onFakeClock()

	it.beforeEach(({ clock }) => {
		clock.set(new Date('2026-04-29T12:00:00Z'))
	})

	it('renders a <time> element with data-slot="time-ago"', () => {
		const { container } = renderUI(<TimeAgo value={new Date()} />)

		const el = bySlot(container, 'time-ago')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('TIME')
	})

	it('sets the dateTime attribute to the ISO string', () => {
		const date = new Date('2026-04-29T11:30:00Z')

		const { container } = renderUI(<TimeAgo value={date} />)

		expect(bySlot(container, 'time-ago')).toHaveAttribute('dateTime', date.toISOString())
	})

	it('renders a relative string for past timestamps', () => {
		const past = new Date(Date.now() - 5 * MINUTE)

		const { container } = renderUI(<TimeAgo value={past} locale="en-US" />)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('5 minutes ago')
	})

	it('formats in the locale of an enclosing LocaleProvider', () => {
		const past = new Date(Date.now() - 3 * HOUR)

		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				<TimeAgo value={past} />
			</LocaleProvider>,
		)

		expect(getSlot(container, 'time-ago')).toHaveTextContent('vor 3 Stunden')
	})

	it('lets an explicit locale win over an enclosing LocaleProvider', () => {
		const past = new Date(Date.now() - 3 * HOUR)

		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				<TimeAgo value={past} locale="en-US" />
			</LocaleProvider>,
		)

		expect(getSlot(container, 'time-ago')).toHaveTextContent('3 hours ago')
	})

	it('renders a relative string for future timestamps', () => {
		const future = new Date(Date.now() + 3 * HOUR)

		const { container } = renderUI(<TimeAgo value={future} locale="en-US" />)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('in 3 hours')
	})

	it.for([
		['a numeric timestamp', (past: number) => past],
		['an ISO string', (past: number) => new Date(past).toISOString()],
	] as const)('accepts %s', ([, toValue]) => {
		const past = Date.now() - 2 * DAY

		const { container } = renderUI(<TimeAgo value={toValue(past)} locale="en-US" />)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('2 days ago')
	})

	it('renders no tooltip by default', () => {
		const { container } = renderUI(<TimeAgo value={new Date()} locale="en-US" />)

		// Clicking a plain <time> wires no tooltip, so nothing opens.
		act(() => {
			fireEvent.click(getSlot(container, 'time-ago'))
		})

		expect(bySlot(container, 'tooltip-content')).not.toBeInTheDocument()
	})

	it('reveals the absolute time when composed inside a Tooltip', async ({ clock }) => {
		const date = new Date('2026-04-29T11:30:00Z')

		const { container } = renderUI(
			<Tooltip>
				<TooltipTrigger>
					<TimeAgo value={date} locale="en-US" tabIndex={0} />
				</TooltipTrigger>
				<TooltipContent>{date.toLocaleString('en-US')}</TooltipContent>
			</Tooltip>,
		)

		// The <time> becomes the tooltip trigger and keeps its own anchor. The
		// absolute time mounts only when the tooltip opens. A keyboard focus opens
		// it, and `tabIndex` lets the <time> take that focus.
		await clock.user.tab()

		expect(getSlot(container, 'time-ago')).toHaveFocus()

		expect(bySlot(container, 'tooltip-content')?.textContent).toBe(date.toLocaleString('en-US'))
	})

	it('applies a custom format function', () => {
		const past = new Date(Date.now() - 90 * SECOND)

		const { container } = renderUI(
			<TimeAgo value={past} formatValue={(ms) => `${Math.round(ms)}ms`} />,
		)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('-90000ms')
	})

	it('updates as time passes', async ({ clock }) => {
		const past = new Date(Date.now() - 1 * MINUTE)

		const { container } = renderUI(<TimeAgo value={past} locale="en-US" />)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('1 minute ago')

		await clock.advance(60 * SECOND)

		expect(bySlot(container, 'time-ago')?.textContent).toBe('2 minutes ago')
	})

	it('honors an explicit interval', () => {
		const past = new Date(Date.now() - 1 * MINUTE)

		const setInterval = vi.spyOn(window, 'setInterval')

		renderUI(<TimeAgo value={past} interval={1000} />)

		expect(setInterval).toHaveBeenCalledWith(expect.any(Function), 1000)
	})

	it('forwards HTML attributes to the time element', () => {
		const { container } = renderUI(<TimeAgo value={new Date()} id="ts" className="custom" />)

		const el = bySlot(container, 'time-ago')

		expect(el).toHaveAttribute('id', 'ts')

		expect(el?.className).toContain('custom')
	})

	it('puts a skeleton line in the <time> on the server', () => {
		const time = getSlot(serverMarkup(<TimeAgo value={new Date()} />), 'time-ago')

		expect(time.tagName).toBe('TIME')

		expect(bySlot(time, 'placeholder')).toHaveAttribute('aria-hidden', 'true')
	})

	it('replaces the skeleton line with the text after the hydration', () => {
		const past = new Date(Date.now() - 5 * MINUTE)

		const { container, onRecoverableError, consoleError } = hydrateServerRender(
			<TimeAgo value={past} locale="en-US" />,
		)

		const time = getSlot(container, 'time-ago')

		expect(bySlot(time, 'placeholder')).toBeNull()

		expect(time).toHaveTextContent('5 minutes ago')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()
	})

	it('shows the text of the server over its sizer from the server markup', () => {
		const past = new Date(Date.now() - 5 * MINUTE)

		const value = formatTimeAgoText(past, { locale: 'en-US' })

		if (value === null) throw new Error('expected a text')

		const time = getSlot(serverMarkup(<TimeAgo value={value} locale="en-US" />), 'time-ago')

		expect(bySlot(time, 'placeholder')).toBeNull()

		expect(time.querySelector(':scope > span:not([aria-hidden])')).toHaveTextContent(
			'5 minutes ago',
		)

		expect(time.querySelectorAll(':scope > span[aria-hidden="true"]')).toHaveLength(
			value.sizer.length,
		)
	})

	it('writes the text of the clock of the reader after the hydration, inside the sizer', ({
		clock,
	}) => {
		const value = formatTimeAgoText(new Date(Date.now() - 5 * MINUTE), { locale: 'en-US' })

		if (value === null) throw new Error('expected a text')

		clock.set(new Date(Date.now() + 2 * MINUTE))

		const { container, onRecoverableError, consoleError } = hydrateServerRender(
			<TimeAgo value={value} locale="en-US" />,
		)

		const time = getSlot(container, 'time-ago')

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		expect(time.querySelector(':scope > span:not([aria-hidden])')).toHaveTextContent(
			'7 minutes ago',
		)

		// The sizer holds a text of the same width: one digit, tabular.
		expect(value.sizer).toContain('5 minutes ago')
	})

	it.each([
		['in another locale', 'de'],
		['with no locale', undefined],
	])('shows no text and no sizer of the server %s', (_, locale) => {
		const value = formatTimeAgoText(new Date(Date.now() - 5 * MINUTE), { locale: 'en-US' })

		if (value === null) throw new Error('expected a text')

		const time = getSlot(serverMarkup(<TimeAgo value={value} locale={locale} />), 'time-ago')

		expect(time.children).toHaveLength(1)

		expect(time.firstElementChild).toHaveAttribute('data-slot', 'placeholder')
	})

	it('renders a plain <span> (not an empty <time>) when the date is invalid', () => {
		const { container } = renderUI(<TimeAgo value="not-a-date" />)

		const el = bySlot(container, 'time-ago')

		expect(el).toBeInTheDocument()

		// No machine-readable timestamp exists, so it must not be a <time>.
		expect(el?.tagName).toBe('SPAN')

		expect(el).not.toHaveAttribute('dateTime')
	})
})
