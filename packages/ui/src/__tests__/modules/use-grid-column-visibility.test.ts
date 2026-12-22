import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useGridColumnVisibility } from '../../modules/grid/use-grid-column-visibility'

const columns = [{ id: 1 }, { id: 2 }]

describe('useGridColumnVisibility', () => {
	it('gives a hidden set with the declared ids, and the bound set itself when it holds them', () => {
		const { result, rerender } = renderHook(
			({ hidden }) => useGridColumnVisibility({ columns, hidden }),
			{ initialProps: { hidden: new Set<string | number>(['2']) } },
		)

		expect(result.current.hidden).toEqual(new Set([2]))

		const declared = new Set<string | number>([2])

		rerender({ hidden: declared })

		expect(result.current.hidden).toBe(declared)
	})
})
