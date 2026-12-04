import { renderHook } from '@testing-library/react'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { Mark } from '../../primitives/mark/mark'
import { useMarkPress } from '../../primitives/mark/use-mark-press'
import { bySlot, renderUI } from '../helpers'

describe('Mark', () => {
	it('renders a span element', () => {
		const { container } = renderUI(<Mark />)

		const mark = bySlot(container, 'mark')

		expect(mark).toBeInTheDocument()

		expect(mark?.tagName).toBe('SPAN')
	})

	it('passes native attributes and a ref to the mark', () => {
		const ref = createRef<HTMLSpanElement>()

		const { container } = renderUI(<Mark ref={ref} data-testid="mark" />)

		const mark = bySlot(container, 'mark')

		expect(ref.current).toBe(mark)

		expect(mark).toHaveAttribute('data-testid', 'mark')
	})

	it('takes its shape from a class, with no inline style at rest', () => {
		const { container } = renderUI(<Mark className="rounded-full" />)

		const mark = bySlot(container, 'mark')

		expect(mark?.className).toContain('rounded-full')

		expect(mark?.className).not.toContain('rounded-lg')

		expect(mark?.getAttribute('style')).toBeNull()
	})
})

describe('useMarkPress', () => {
	it('returns ref and tapHandlers', () => {
		const { result } = renderHook(() => useMarkPress())

		expect(result.current).toHaveProperty('ref')

		expect(result.current).toHaveProperty('tapHandlers')

		expect(result.current.tapHandlers).toHaveProperty('onPointerDown')

		expect(result.current.tapHandlers).toHaveProperty('onPointerUp')

		expect(result.current.tapHandlers).toHaveProperty('onPointerLeave')
	})
})
