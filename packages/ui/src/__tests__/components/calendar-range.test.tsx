import type { ReactElement, ReactNode } from 'react'
import { describe, expect, vi } from 'vitest'
import { CalendarRange, CalendarRangeInternal } from '../../components/calendar/calendar-range'
import { Fieldset } from '../../components/fieldset'
import { act, bySlot, fireEvent, renderUI, screen } from '../helpers'
import { it } from '../helpers/fake-clock'

function d(year: number, month: number, day: number) {
	return new Date(year, month - 1, day)
}

function findDay(day: number) {
	const days = screen.getAllByRole('option')

	return days.find((b) => b.textContent?.trim() === String(day))
}

describe('CalendarRange', () => {
	it('passes the native attributes to the calendar root', () => {
		const { container } = renderUI(<CalendarRange id="stay" data-testid="stay" />)

		expect(screen.getByTestId('stay')).toBe(bySlot(container, 'calendar'))

		expect(screen.getByTestId('stay')).toHaveAttribute('id', 'stay')
	})

	it('applies a custom className to the calendar root', () => {
		const { container } = renderUI(
			<CalendarRangeInternal
				className="custom"
				rangeStart={d(2024, 3, 5)}
				rangeEnd={d(2024, 3, 10)}
			/>,
		)

		expect(bySlot(container, 'calendar')?.className).toContain('custom')
	})

	it('marks the range start and end cells as selected', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 10)} />)

		expect(findDay(5)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(10)).toHaveAttribute('aria-selected', 'true')
	})

	it('marks the day listbox multiselectable, as both endpoints are selected', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 10)} />)

		expect(screen.getByRole('listbox')).toHaveAttribute('aria-multiselectable', 'true')
	})

	it('gives no mark to its endpoints, which keep their own fill', () => {
		const { container } = renderUI(
			<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 10)} />,
		)

		expect(container.querySelector('[data-slot="mark"]')).toBeNull()
	})

	it('selects the cells inside the range and paints them with a soft background', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 10)} />)

		const inside = findDay(7)

		expect(inside).toHaveAttribute('aria-selected', 'true')

		expect(inside).toHaveAttribute('data-variant', 'soft')

		expect(findDay(11)).toHaveAttribute('aria-selected', 'false')

		expect(inside?.className).toContain('rounded-none')
	})

	it('squares the inner corners of both edges in either selection order', () => {
		// The later day first, as a reader who picks the end before the start.
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 10)} rangeEnd={d(2024, 3, 5)} />)

		expect(findDay(5)?.className).toContain('rounded-e-none')

		expect(findDay(10)?.className).toContain('rounded-s-none')

		expect(findDay(7)?.className).toContain('rounded-none')
	})

	it('keeps each corner of a one-day range round', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 5)} />)

		expect(findDay(5)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(5)?.className).not.toMatch(/rounded-[se]-none/)
	})

	it('calls onHoverDateChange on mouse enter and leave of a day cell', () => {
		const onHoverDateChange = vi.fn()

		renderUI(
			<CalendarRangeInternal
				rangeStart={d(2024, 3, 5)}
				rangeEnd={d(2024, 3, 10)}
				onHoverDateChange={onHoverDateChange}
			/>,
		)

		const day = findDay(7) as HTMLElement

		fireEvent.mouseEnter(day)

		expect(onHoverDateChange).toHaveBeenCalledWith(expect.any(Date))

		fireEvent.mouseLeave(day)

		expect(onHoverDateChange).toHaveBeenCalledWith(null)
	})

	it('calls onHoverDateChange with the day that gets the focus', () => {
		const onHoverDateChange = vi.fn()

		renderUI(
			<CalendarRangeInternal rangeStart={d(2024, 3, 5)} onHoverDateChange={onHoverDateChange} />,
		)

		act(() => findDay(9)?.focus())

		expect(onHoverDateChange).toHaveBeenCalledWith(d(2024, 3, 9))
	})

	describe.each<
		[string, (range: ReactNode) => ReactElement, { disabled?: boolean; readOnly?: boolean }]
	>([
		['read-only', (range) => <>{range}</>, { readOnly: true }],
		['disabled', (range) => <>{range}</>, { disabled: true }],
		['in a disabled Fieldset', (range) => <Fieldset disabled>{range}</Fieldset>, {}],
	])('while %s', (_, wrap, lock) => {
		it('reports no hover and paints no preview band', () => {
			const onHoverDateChange = vi.fn()

			renderUI(
				wrap(
					<CalendarRangeInternal
						{...lock}
						rangeStart={d(2024, 3, 5)}
						hoverDate={d(2024, 3, 8)}
						onHoverDateChange={onHoverDateChange}
					/>,
				),
			)

			fireEvent.mouseEnter(findDay(10) as HTMLElement)

			act(() => findDay(9)?.focus())

			expect(onHoverDateChange).not.toHaveBeenCalled()

			expect(findDay(8)).not.toHaveAttribute('data-variant', 'solid')

			expect(findDay(7)?.className).not.toContain('rounded-none')
		})
	})

	it('paints the hoverDate preview as the range end but selects only the start', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 5)} hoverDate={d(2024, 3, 8)} />)

		expect(findDay(5)).toHaveAttribute('aria-selected', 'true')

		// The preview end paints as an endpoint, but the reader has not picked it.
		expect(findDay(8)).toHaveAttribute('aria-selected', 'false')

		expect(findDay(8)).toHaveAttribute('data-variant', 'solid')

		expect(findDay(7)).toHaveAttribute('aria-selected', 'false')

		expect(findDay(7)?.className).toContain('rounded-none')

		expect(findDay(12)).toHaveAttribute('aria-selected', 'false')
	})

	it('ignores a hover preview with no rangeStart', ({ clock }) => {
		// With no endpoint, the grid opens on the month of the clock.
		clock.set(new Date(2024, 2, 1, 12))

		renderUI(<CalendarRangeInternal hoverDate={d(2024, 3, 8)} />)

		expect(findDay(8)).toHaveAttribute('aria-selected', 'false')
	})

	it('keeps a lone rangeEnd as the endpoint under a hover preview with no rangeStart', () => {
		renderUI(<CalendarRangeInternal rangeEnd={d(2024, 3, 10)} hoverDate={d(2024, 3, 8)} />)

		expect(findDay(10)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(8)).toHaveAttribute('aria-selected', 'false')
	})

	it('uses rangeStart as the default month when no end is provided', () => {
		renderUI(<CalendarRangeInternal rangeStart={d(2024, 3, 15)} />)

		expect(screen.getByText('March 2024')).toBeInTheDocument()
	})

	it('falls back to rangeEnd for the default month when there is no start', () => {
		renderUI(<CalendarRangeInternal rangeEnd={d(2024, 5, 20)} />)

		expect(screen.getByText('May 2024')).toBeInTheDocument()
	})

	it('follows endpoints that the parent moves to another month', () => {
		const { rerender } = renderUI(
			<CalendarRangeInternal rangeStart={d(2024, 3, 5)} rangeEnd={d(2024, 3, 10)} />,
		)

		rerender(<CalendarRangeInternal rangeStart={d(2024, 7, 1)} rangeEnd={d(2024, 7, 31)} />)

		expect(screen.getByText('July 2024')).toBeInTheDocument()
	})
})

describe('CalendarRange value', () => {
	it('selects the range of two presses, in day order', () => {
		const onValueChange = vi.fn()

		renderUI(<CalendarRange defaultMonth={d(2024, 3, 1)} onValueChange={onValueChange} />)

		fireEvent.click(findDay(12) as HTMLElement)

		// The first press sets the start, and reports no value yet.
		expect(onValueChange).not.toHaveBeenCalled()

		expect(findDay(12)).toHaveAttribute('aria-selected', 'true')

		fireEvent.click(findDay(5) as HTMLElement)

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([d(2024, 3, 5), d(2024, 3, 12)])

		for (const day of [5, 8, 12]) expect(findDay(day)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(13)).toHaveAttribute('aria-selected', 'false')
	})

	it('previews the band from the start to the hovered day, and selects only the start', () => {
		const onHoverDateChange = vi.fn()

		renderUI(
			<CalendarRangeInternal defaultMonth={d(2024, 3, 1)} onHoverDateChange={onHoverDateChange} />,
		)

		fireEvent.click(findDay(5) as HTMLElement)

		fireEvent.mouseEnter(findDay(9) as HTMLElement)

		expect(onHoverDateChange).toHaveBeenLastCalledWith(d(2024, 3, 9))

		expect(findDay(7)?.className).toContain('rounded-none')

		expect(findDay(7)).toHaveAttribute('aria-selected', 'false')
	})

	it('shows the defaultValue and opens on its month', () => {
		renderUI(<CalendarRange defaultValue={[d(2024, 7, 3), d(2024, 7, 6)]} />)

		expect(screen.getByText('July 2024')).toBeInTheDocument()

		for (const day of [3, 4, 6]) expect(findDay(day)).toHaveAttribute('aria-selected', 'true')
	})

	it('keeps a controlled value that the parent does not change', () => {
		const onValueChange = vi.fn()

		const value: [Date, Date] = [d(2024, 3, 1), d(2024, 3, 2)]

		renderUI(<CalendarRange value={value} onValueChange={onValueChange} />)

		fireEvent.click(findDay(10) as HTMLElement)

		fireEvent.click(findDay(12) as HTMLElement)

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith([d(2024, 3, 10), d(2024, 3, 12)])

		// The pick ends, so the calendar shows the value of the parent again.
		expect(findDay(1)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(11)).toHaveAttribute('aria-selected', 'false')
	})

	it('reports no change for a pick of the range that is already selected', () => {
		const onValueChange = vi.fn()

		renderUI(
			<CalendarRange
				defaultValue={[d(2024, 3, 5), d(2024, 3, 12)]}
				onValueChange={onValueChange}
			/>,
		)

		fireEvent.click(findDay(12) as HTMLElement)

		fireEvent.click(findDay(5) as HTMLElement)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it('starts a new pick on the press after a range', () => {
		renderUI(<CalendarRange defaultValue={[d(2024, 3, 1), d(2024, 3, 4)]} />)

		fireEvent.click(findDay(20) as HTMLElement)

		expect(findDay(20)).toHaveAttribute('aria-selected', 'true')

		expect(findDay(2)).toHaveAttribute('aria-selected', 'false')
	})

	it('fires onDayClick for each press of a pick', () => {
		const onDayClick = vi.fn()

		renderUI(<CalendarRange defaultMonth={d(2024, 3, 1)} onDayClick={onDayClick} />)

		fireEvent.click(findDay(5) as HTMLElement)

		fireEvent.click(findDay(8) as HTMLElement)

		expect(onDayClick.mock.calls).toEqual([[d(2024, 3, 5)], [d(2024, 3, 8)]])
	})

	it('takes no pick while read-only', () => {
		const onValueChange = vi.fn()

		renderUI(<CalendarRange readOnly defaultMonth={d(2024, 3, 1)} onValueChange={onValueChange} />)

		fireEvent.click(findDay(5) as HTMLElement)

		fireEvent.click(findDay(8) as HTMLElement)

		expect(onValueChange).not.toHaveBeenCalled()

		expect(findDay(5)).toHaveAttribute('aria-selected', 'false')
	})

	it('leaves the pick to a parent that steers an endpoint', () => {
		const onValueChange = vi.fn()

		renderUI(
			<CalendarRangeInternal
				rangeStart={null}
				rangeEnd={null}
				defaultMonth={d(2024, 3, 1)}
				onValueChange={onValueChange}
			/>,
		)

		fireEvent.click(findDay(5) as HTMLElement)

		fireEvent.click(findDay(8) as HTMLElement)

		expect(onValueChange).not.toHaveBeenCalled()

		expect(findDay(5)).toHaveAttribute('aria-selected', 'false')
	})

	it('shows the controlled month and asks for the next one', () => {
		const onMonthChange = vi.fn()

		renderUI(<CalendarRange month={d(2024, 3, 1)} onMonthChange={onMonthChange} />)

		fireEvent.click(screen.getByLabelText('Next month'))

		expect(onMonthChange).toHaveBeenCalledExactlyOnceWith(d(2024, 4, 1))

		expect(screen.getByText('March 2024')).toBeInTheDocument()
	})
})
