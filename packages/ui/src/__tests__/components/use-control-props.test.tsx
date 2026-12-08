import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ControlContextValue } from '../../components/control/context'
import { ControlContext } from '../../components/control/context'
import { useControlProps } from '../../components/control/use-control-props'

function withControl(value: ControlContextValue | undefined) {
	return function Wrapper({ children }: { children: ReactNode }) {
		return <ControlContext value={value}>{children}</ControlContext>
	}
}

describe('useControlProps', () => {
	it('returns undefined for every field with no input or context', () => {
		const { result } = renderHook(() => useControlProps())

		expect(result.current).toEqual({
			id: undefined,
			autoComplete: undefined,
			disabled: undefined,
			required: undefined,
			readOnly: undefined,
			invalid: undefined,
		})
	})

	it('falls back to Control context when explicit input is omitted', () => {
		const { result } = renderHook(() => useControlProps(), {
			wrapper: withControl({
				id: 'ctl-id',
				autoComplete: 'email',
				disabled: true,
				required: true,
				readOnly: true,
				severity: 'error',
			}),
		})

		expect(result.current).toEqual({
			id: 'ctl-id',
			autoComplete: 'email',
			disabled: true,
			required: true,
			readOnly: true,
			invalid: true,
			validation: { 'data-invalid': '', 'aria-invalid': true },
		})
	})

	it('explicit input wins over Control context', () => {
		// The ids differ, so the hook also warns (see `control.test.tsx`).
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { result } = renderHook(
			() =>
				useControlProps({
					id: 'mine',
					autoComplete: 'name',
					disabled: false,
					required: false,
					readOnly: false,
				}),
			{
				wrapper: withControl({
					id: 'ctl-id',
					autoComplete: 'email',
					disabled: true,
					required: true,
					readOnly: true,
				}),
			},
		)

		expect(result.current.id).toBe('mine')

		expect(result.current.autoComplete).toBe('name')

		expect(result.current.disabled).toBe(false)

		expect(result.current.required).toBe(false)

		expect(result.current.readOnly).toBe(false)

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('htmlFor="mine"'))
	})

	it('resolves invalid from the form-bound flag when Control has none', () => {
		const { result } = renderHook(() => useControlProps({ invalid: true }))

		expect(result.current.invalid).toBe(true)
	})

	it('preserves undefined when neither Control nor the bound field mark invalid', () => {
		const { result } = renderHook(() => useControlProps({}), {
			wrapper: withControl({ id: 'x' }),
		})

		expect(result.current.invalid).toBeUndefined()
	})

	const invalidPair = { 'data-invalid': '', 'aria-invalid': true }

	it.for<{
		name: string
		severity: ControlContextValue['severity']
		invalid?: boolean
		expected: { invalid: true | undefined; validation: Record<string, unknown> }
	}>([
		{
			name: 'OR-merges an ambient error severity with the form-bound flag',
			severity: 'error',
			invalid: false,
			expected: { invalid: true, validation: invalidPair },
		},
		{
			name: 'resolves severity="error" to invalid plus the invalid attribute pair',
			severity: 'error',
			expected: { invalid: true, validation: invalidPair },
		},
		{
			name: 'resolves severity="warning" to data-warning without marking invalid',
			severity: 'warning',
			expected: { invalid: undefined, validation: { 'data-warning': '' } },
		},
		{
			name: 'resolves severity="success" to data-valid without marking invalid',
			severity: 'success',
			expected: { invalid: undefined, validation: { 'data-valid': '' } },
		},
		{
			name: 'lets invalid win over a warning severity',
			severity: 'warning',
			invalid: true,
			expected: { invalid: true, validation: invalidPair },
		},
	])('$name', ({ severity, invalid, expected }) => {
		const input = invalid === undefined ? {} : { invalid }

		const { result } = renderHook(() => useControlProps(input), {
			wrapper: withControl({ id: 'x', severity }),
		})

		expect(result.current.invalid).toBe(expected.invalid)

		expect(result.current.validation).toEqual(expected.validation)
	})
})

describe('useControlProps explicitInvalid', () => {
	const invalidPair = { 'data-invalid': '', 'aria-invalid': true }

	it.each([
		{
			name: 'sets the state on with no binding and no severity',
			severity: undefined,
			input: { explicitInvalid: true },
			expected: { invalid: true, validation: invalidPair },
		},
		{
			name: 'sets the state off over an error severity',
			severity: 'error' as const,
			input: { explicitInvalid: false },
			expected: { invalid: false, validation: undefined },
		},
		{
			name: 'sets the state off over a bound error',
			severity: undefined,
			input: { invalid: true, explicitInvalid: false },
			expected: { invalid: false, validation: undefined },
		},
		{
			name: 'turns off a warning ring',
			severity: 'warning' as const,
			input: { explicitInvalid: false },
			expected: { invalid: false, validation: undefined },
		},
	])('$name', ({ severity, input, expected }) => {
		const { result } = renderHook(() => useControlProps(input), {
			wrapper: withControl({ id: 'x', severity }),
		})

		expect(result.current.invalid).toBe(expected.invalid)

		expect(result.current.validation).toEqual(expected.validation)
	})
})
