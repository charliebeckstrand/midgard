import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useFormField } from '../../primitives/form/context'
import { useFormToggle } from '../../primitives/form/use-form-toggle'
import { makeChangeEvent, makeFocusEvent } from '../helpers'
import { makeFormWrapper } from '../helpers/form-wrapper'

describe('useFormToggle', () => {
	it('passes checked and onChange through outside a Form', () => {
		const onChange = vi.fn()

		const { result } = renderHook(() => useFormToggle({ checked: true, onChange }))

		expect(result.current.checked).toBe(true)

		expect(result.current.onChange).toBe(onChange)

		expect(result.current.invalid).toBeUndefined()
	})

	it('reads the form field, writes back through it, and marks it touched when no checked prop', () => {
		const wrapper = makeFormWrapper({ defaultValues: { agree: false } })

		const { result } = renderHook(
			() => ({
				toggle: useFormToggle({ name: 'agree' }),
				field: useFormField('agree'),
			}),
			{ wrapper },
		)

		expect(result.current.toggle.checked).toBe(false)

		act(() => {
			result.current.toggle.onChange?.(
				makeChangeEvent<HTMLInputElement>({ target: { checked: true } as HTMLInputElement }),
			)
		})

		expect(result.current.toggle.checked).toBe(true)

		expect(result.current.field?.value).toBe(true)

		expect(result.current.field?.touched).toBe(true)
	})

	it('lets an explicit checked prop win over the form field', () => {
		const onChange = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { agree: false } })

		const { result } = renderHook(
			() => ({
				toggle: useFormToggle({ name: 'agree', checked: true, onChange }),
				field: useFormField('agree'),
			}),
			{ wrapper },
		)

		expect(result.current.toggle.checked).toBe(true)

		// The consumer's own handler resolves; changes do not reach the store.
		expect(result.current.toggle.onChange).toBe(onChange)

		act(() => {
			result.current.toggle.onChange?.(
				makeChangeEvent<HTMLInputElement>({ target: { checked: true } as HTMLInputElement }),
			)
		})

		expect(result.current.field?.value).toBe(false)

		// The field's error state still surfaces for useControlProps.
		expect(result.current.toggle.invalid).toBe(false)
	})

	// The field write runs also after a `preventDefault` of the consumer
	// (CONVENTIONS §3.9).
	it('chains the consumer onChange while bound, and writes the field also after its preventDefault', () => {
		const onChange = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { agree: false } })

		const { result } = renderHook(
			() => ({
				toggle: useFormToggle({ name: 'agree', onChange }),
				field: useFormField('agree'),
			}),
			{ wrapper },
		)

		act(() => {
			result.current.toggle.onChange?.(
				makeChangeEvent<HTMLInputElement>({
					target: { checked: true } as HTMLInputElement,
					defaultPrevented: true,
				}),
			)
		})

		expect(onChange).toHaveBeenCalled()

		expect(result.current.field?.value).toBe(true)
	})

	it('chains the consumer onBlur while bound, and marks the field touched also after its preventDefault', () => {
		const onBlur = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { agree: false } })

		const { result } = renderHook(
			() => ({
				toggle: useFormToggle({ name: 'agree', onBlur }),
				field: useFormField('agree'),
			}),
			{ wrapper },
		)

		act(() => {
			result.current.toggle.onBlur?.(makeFocusEvent<HTMLInputElement>({ defaultPrevented: true }))
		})

		expect(onBlur).toHaveBeenCalledOnce()

		expect(result.current.field?.touched).toBe(true)
	})

	it('passes onBlur through while an explicit checked prop wins', () => {
		const onBlur = vi.fn()

		const wrapper = makeFormWrapper({ defaultValues: { agree: false } })

		const { result } = renderHook(() => useFormToggle({ name: 'agree', checked: true, onBlur }), {
			wrapper,
		})

		expect(result.current.onBlur).toBe(onBlur)
	})
})
