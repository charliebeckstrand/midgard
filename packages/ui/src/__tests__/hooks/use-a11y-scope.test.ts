import { act, renderHook } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import type { A11yRelation } from '../../hooks/a11y/use-a11y-scope'
import { useA11yScope } from '../../hooks/a11y/use-a11y-scope'

const SLOTS = { title: 'labelledby', description: 'describedby' } as const satisfies Record<
	string,
	A11yRelation
>

describe('useA11yScope', () => {
	it('honors an explicit id and derives sub-ids', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'field', slots: SLOTS }))

		expect(result.current.id).toBe('field')

		expect(result.current.ids.title).toBe('field-title')

		expect(result.current.ids.description).toBe('field-description')

		expect(result.current.sub('extra')).toBe('field-extra')
	})

	it('omits aria attributes until a slot registers', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }))

		expect(result.current.ariaProps['aria-labelledby']).toBeUndefined()

		expect(result.current.ariaProps['aria-describedby']).toBeUndefined()
	})

	it('composes each attribute from only its registered slots', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }))

		act(() => {
			result.current.register.title()
		})

		expect(result.current.ariaProps['aria-labelledby']).toBe('x-title')

		expect(result.current.ariaProps['aria-describedby']).toBeUndefined()

		act(() => {
			result.current.register.description()
		})

		expect(result.current.ariaProps['aria-describedby']).toBe('x-description')
	})

	it('composes a registered rendered id over the derived one', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }))

		act(() => {
			result.current.register.title('custom-title')
		})

		expect(result.current.ariaProps['aria-labelledby']).toBe('custom-title')
	})

	// StrictMode runs each state updater twice, so an updater that changed the
	// state that it read dropped the count by two.
	it('reference-counts a slot so one unmount keeps a co-mounted id', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }), {
			wrapper: StrictMode,
		})

		let cleanupA = () => {}

		let cleanupB = () => {}

		act(() => {
			cleanupA = result.current.register.description('shared')

			cleanupB = result.current.register.description('shared')
		})

		expect(result.current.ariaProps['aria-describedby']).toBe('shared')

		act(() => {
			cleanupA()
		})

		expect(result.current.ariaProps['aria-describedby']).toBe('shared')

		act(() => {
			cleanupB()
		})

		expect(result.current.ariaProps['aria-describedby']).toBeUndefined()
	})

	it('deregisters a slot when its cleanup runs', () => {
		const { result } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }))

		let cleanup = () => {}

		act(() => {
			cleanup = result.current.register.title()
		})

		expect(result.current.ariaProps['aria-labelledby']).toBe('x-title')

		act(() => {
			cleanup()
		})

		expect(result.current.ariaProps['aria-labelledby']).toBeUndefined()
	})

	it('registers the derived id of a new scope id', () => {
		const { result, rerender } = renderHook(({ id }) => useA11yScope({ id, slots: SLOTS }), {
			initialProps: { id: 'x' },
		})

		rerender({ id: 'y' })

		act(() => {
			result.current.register.title()
		})

		expect(result.current.ariaProps['aria-labelledby']).toBe('y-title')
	})

	it('keeps ids and register referentially stable across re-renders', () => {
		const { result, rerender } = renderHook(() => useA11yScope({ id: 'x', slots: SLOTS }))

		const firstIds = result.current.ids

		const firstRegister = result.current.register

		rerender()

		expect(result.current.ids).toBe(firstIds)

		expect(result.current.register).toBe(firstRegister)
	})
})
