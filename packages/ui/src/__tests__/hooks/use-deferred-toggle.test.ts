import { act, renderHook } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useDeferredToggle } from '../../hooks/use-deferred-toggle'

describe('useDeferredToggle', () => {
	it('writes the value immediately when committed', () => {
		const setValue = vi.fn()

		const { result } = renderHook(() =>
			useDeferredToggle<string>({ multiple: false, nullable: false, value: undefined, setValue }),
		)

		act(() => {
			result.current.commit('a')
		})

		expect(setValue).toHaveBeenCalledOnce()
	})

	it('freezes the menu selection to the prior value until flushed', () => {
		const setValue = vi.fn()

		const { result, rerender } = renderHook(
			({ value }: { value: string | undefined }) =>
				useDeferredToggle<string>({ multiple: false, nullable: false, value, setValue }),
			{ initialProps: { value: 'a' as string | undefined } },
		)

		act(() => {
			result.current.commit('b')
		})

		// Parent re-renders with the new value; the menu still reflects the prior
		// selection until flushed.
		rerender({ value: 'b' })

		expect(result.current.selectionValue).toBe('a')

		act(() => {
			result.current.flushPending()
		})

		expect(result.current.selectionValue).toBe('b')
	})

	it('freezes an empty selection until flushed', () => {
		const setValue = vi.fn()

		const { result, rerender } = renderHook(
			({ value }: { value: string | undefined }) =>
				useDeferredToggle<string>({ multiple: false, nullable: false, value, setValue }),
			{ initialProps: { value: undefined as string | undefined } },
		)

		act(() => {
			result.current.commit('a')
		})

		rerender({ value: 'a' })

		expect(result.current.selectionValue).toBeUndefined()
	})

	it('tracks the live value when nothing has been committed', () => {
		const setValue = vi.fn()

		const { result, rerender } = renderHook(
			({ value }: { value: string | undefined }) =>
				useDeferredToggle<string>({ multiple: false, nullable: false, value, setValue }),
			{ initialProps: { value: 'a' as string | undefined } },
		)

		expect(result.current.selectionValue).toBe('a')

		rerender({ value: 'b' })

		expect(result.current.selectionValue).toBe('b')
	})

	it('flushPending is a no-op when nothing has been committed', () => {
		const setValue = vi.fn()

		const { result } = renderHook(() =>
			useDeferredToggle<string>({ multiple: false, nullable: false, value: 'a', setValue }),
		)

		act(() => {
			result.current.flushPending()
		})

		expect(result.current.selectionValue).toBe('a')
	})

	// toggle writes synchronously, once, through an updater of the previous value.
	it.each<
		[
			string,
			Parameters<typeof useDeferredToggle<string>>[0]['value'],
			boolean,
			boolean,
			string,
			unknown,
		]
	>([
		['sets the new value in single mode', undefined, false, false, 'a', 'a'],
		[
			'returns undefined when reselecting the same value in nullable mode',
			'a',
			false,
			true,
			'a',
			undefined,
		],
		['adds an unselected value to the array in multiple mode', ['a'], true, false, 'b', ['a', 'b']],
		['starts the array from no value in multiple mode', undefined, true, false, 'a', ['a']],
		[
			'adds a value to the array in multiple mode that is also nullable',
			['a'],
			true,
			true,
			'b',
			['a', 'b'],
		],
		[
			'removes an already-selected value from the array in multiple mode',
			['a', 'b'],
			true,
			false,
			'a',
			['b'],
		],
	])('toggle %s', (_name, value, multiple, nullable, next, expected) => {
		const setValue = vi.fn()

		const { result } = renderHook(() =>
			useDeferredToggle<string>({ multiple, nullable, value, setValue }),
		)

		act(() => {
			result.current.toggle(next)
		})

		expect(setValue).toHaveBeenCalledOnce()

		const updater = setValue.mock.calls[0]?.[0]

		expect(updater(value)).toEqual(expected)
	})

	it('puts a value that is toggled off and on again back in its place in multiple mode', () => {
		const { result } = renderHook(() => {
			const [value, setValue] = useState<string | string[] | undefined>(['a', 'b'])

			return {
				value,
				...useDeferredToggle<string>({ multiple: true, nullable: false, value, setValue }),
			}
		})

		act(() => {
			result.current.toggle('a')
		})

		expect(result.current.value).toEqual(['b'])

		act(() => {
			result.current.toggle('a')
		})

		expect(result.current.value).toEqual(['a', 'b'])
	})

	it('keeps the identity of toggle when nullable changes, and toggles with the new flag', () => {
		const setValue = vi.fn()

		const { result, rerender } = renderHook(
			({ nullable }: { nullable: boolean }) =>
				useDeferredToggle<string>({ multiple: false, nullable, value: 'a', setValue }),
			{ initialProps: { nullable: true } },
		)

		const { toggle } = result.current

		// The default of `nullable` follows the value, so it flips on the first pick.
		rerender({ nullable: false })

		expect(result.current.toggle).toBe(toggle)

		act(() => {
			result.current.toggle('a')
		})

		const updater = setValue.mock.calls[0]?.[0] as (prev: string | undefined) => string | undefined

		// A toggle of the selected value does not clear it when the flag is off.
		expect(updater('a')).toBe('a')
	})

	// An owner with state for the value and for `open`, so that a pick and a close
	// can land in one batch, as they do in a host.
	function renderOwned() {
		return renderHook(() => {
			const [value, setValue] = useState<string | string[] | undefined>('a')

			const [open, setOpen] = useState(true)

			const toggle = useDeferredToggle<string>({
				multiple: false,
				nullable: false,
				value,
				setValue,
				open,
			})

			return { ...toggle, setOpen }
		})
	}

	it('keeps the snapshot when the owner closes in a later render than the pick', () => {
		const { result } = renderOwned()

		act(() => {
			result.current.commit('b')
		})

		act(() => {
			result.current.setOpen(false)
		})

		expect(result.current.selectionValue).toBe('a')
	})

	it('freezes the prior value when a pick and a close land in one batch', () => {
		const { result } = renderOwned()

		act(() => {
			result.current.commit('b')

			result.current.setOpen(false)
		})

		expect(result.current.selectionValue).toBe('a')

		act(() => {
			result.current.flushPending()
		})

		expect(result.current.selectionValue).toBe('b')
	})
})
