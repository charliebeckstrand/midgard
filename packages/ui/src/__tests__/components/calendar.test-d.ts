import type { ComponentProps } from 'react'
import { describe, expectTypeOf, it } from 'vitest'
import type { Calendar, CalendarHandle, CalendarRange } from '../../components/calendar'

describe('Calendar', () => {
	it('takes no prop by which a parent in ui steers it or paints its days', () => {
		expectTypeOf<ComponentProps<typeof Calendar>>().not.toHaveProperty('active')

		expectTypeOf<ComponentProps<typeof Calendar>>().not.toHaveProperty('footerRef')

		expectTypeOf<ComponentProps<typeof Calendar>>().not.toHaveProperty('listboxId')

		expectTypeOf<ComponentProps<typeof Calendar>>().not.toHaveProperty('multiselectable')

		expectTypeOf<ComponentProps<typeof Calendar>>().not.toHaveProperty('getDayProps')
	})

	it('gives a handle of the month steps and the picker only', () => {
		expectTypeOf<keyof CalendarHandle>().toEqualTypeOf<'prevMonth' | 'nextMonth' | 'openPicker'>()
	})
})

describe('CalendarRange', () => {
	it('takes no endpoints, no preview, and no prop by which a parent in ui steers it', () => {
		expectTypeOf<ComponentProps<typeof CalendarRange>>().not.toHaveProperty('rangeStart')

		expectTypeOf<ComponentProps<typeof CalendarRange>>().not.toHaveProperty('rangeEnd')

		expectTypeOf<ComponentProps<typeof CalendarRange>>().not.toHaveProperty('hoverDate')

		expectTypeOf<ComponentProps<typeof CalendarRange>>().not.toHaveProperty('onHoverDateChange')

		expectTypeOf<ComponentProps<typeof CalendarRange>>().not.toHaveProperty('active')
	})
})
