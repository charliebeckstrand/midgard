import { fireEvent, render, renderHook, screen } from '@testing-library/react'
import type { MouseEvent } from 'react'
import { createElement, use } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { OffcanvasContext, useOffcanvasClose } from '../../primitives/offcanvas'

describe('OffcanvasContext', () => {
	it('returns null outside provider', () => {
		const { result } = renderHook(() => use(OffcanvasContext))

		expect(result.current).toBeNull()
	})

	it('returns context value inside provider', () => {
		const close = vi.fn()

		const { result } = renderHook(() => use(OffcanvasContext), {
			wrapper: ({ children }) => createElement(OffcanvasContext, { value: { close } }, children),
		})

		expect(result.current).toEqual({ close })
	})
})

describe('useOffcanvasClose', () => {
	// Renders an element that takes the close handler, inside an offcanvas.
	function renderPress(as: 'a' | 'button', onClick?: (event: MouseEvent<HTMLElement>) => void) {
		const close = vi.fn()

		function Press() {
			const closeOffcanvas = useOffcanvasClose()

			return createElement(
				as,
				{
					href: as === 'a' ? '#home' : undefined,
					onClick: (event: MouseEvent<HTMLElement>) => {
						onClick?.(event)

						closeOffcanvas(event)
					},
				},
				'Home',
			)
		}

		render(createElement(OffcanvasContext, { value: { close } }, createElement(Press)))

		return { close, target: screen.getByText('Home') }
	}

	it('closes the offcanvas on a click', () => {
		const { close, target } = renderPress('a')

		fireEvent.click(target)

		expect(close).toHaveBeenCalledOnce()
	})

	it('keeps the offcanvas open when the click is prevented', () => {
		const { close, target } = renderPress('a', (event) => event.preventDefault())

		fireEvent.click(target)

		expect(close).not.toHaveBeenCalled()
	})

	// The browser takes the chord on a link, such as for a new tab.
	it.each([
		['Ctrl', { ctrlKey: true }] as const,
		['Meta', { metaKey: true }] as const,
		['Alt', { altKey: true }] as const,
	])('keeps the offcanvas open on a %s click on a link', (_name, modifier) => {
		const { close, target } = renderPress('a')

		fireEvent.click(target, modifier)

		expect(close).not.toHaveBeenCalled()
	})

	it('closes the offcanvas on a Ctrl click on a button', () => {
		const { close, target } = renderPress('button')

		fireEvent.click(target, { ctrlKey: true })

		expect(close).toHaveBeenCalledOnce()
	})

	it('does nothing outside an offcanvas', () => {
		const { result } = renderHook(() => useOffcanvasClose())

		expect(() =>
			result.current({
				defaultPrevented: false,
				currentTarget: document.createElement('a'),
			} as unknown as MouseEvent<HTMLElement>),
		).not.toThrow()
	})
})
