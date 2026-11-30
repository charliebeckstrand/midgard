import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { GlassProvider, useResolvedGlass } from '../../providers/glass'
import { bySlot, renderUI } from '../helpers'

describe('GlassProvider', () => {
	it('renders with data-slot="glass"', () => {
		const { container } = renderUI(<GlassProvider>content</GlassProvider>)

		const glass = bySlot(container, 'glass')

		expect(glass).toBeInTheDocument()

		expect(glass?.tagName).toBe('SPAN')
	})
})

describe('useResolvedGlass', () => {
	const inGlass = ({ children }: { children: ReactNode }) => (
		<GlassProvider>{children}</GlassProvider>
	)

	it('follows the ambient flag when the prop is not set', () => {
		expect(renderHook(() => useResolvedGlass(undefined)).result.current).toBeUndefined()

		expect(renderHook(() => useResolvedGlass(undefined), { wrapper: inGlass }).result.current).toBe(
			'glass',
		)
	})

	it('turns glass on outside a provider when the prop is true', () => {
		expect(renderHook(() => useResolvedGlass(true)).result.current).toBe('glass')
	})

	it('turns glass off inside a provider when the prop is false', () => {
		expect(
			renderHook(() => useResolvedGlass(false), { wrapper: inGlass }).result.current,
		).toBeUndefined()
	})
})
