import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { createContext } from '../../core/create-context'

describe('createContext', () => {
	it('hook returns provided value when used within provider', () => {
		const [Provider, useValue] = createContext<string>('Test')

		const { result } = renderHook(() => useValue(), {
			wrapper: ({ children }: { children: ReactNode }) => (
				<Provider value="hello">{children}</Provider>
			),
		})

		expect(result.current).toBe('hello')
	})

	it('hook throws an error that names the context when used outside provider', () => {
		const [, useValue] = createContext<string>('Dialog')

		expect(() => renderHook(() => useValue())).toThrow('useDialog must be used within <Dialog>')
	})

	it('hook returns the default when used outside provider', () => {
		const [, useValue] = createContext('Glass', { default: false })

		expect(renderHook(() => useValue()).result.current).toBe(false)
	})

	it('within option names the wrapper in the thrown message', () => {
		const [, useValue] = createContext<string>('MenuState', { within: 'Menu' })

		expect(() => renderHook(() => useValue())).toThrow('useMenuState must be used within <Menu>')
	})

	it('error option overrides the default thrown message', () => {
		const [, useValue] = createContext<string>('Dialog', { error: 'wrap me in <Surrounding>' })

		expect(() => renderHook(() => useValue())).toThrow('wrap me in <Surrounding>')
	})

	it('names the context for React DevTools', () => {
		const [Context] = createContext<string>('Density', { default: '' })

		expect(Context.displayName).toBe('Density')
	})
})
