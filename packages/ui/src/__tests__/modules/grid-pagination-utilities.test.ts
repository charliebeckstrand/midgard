// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { resizePage } from '../../modules/grid/engine/grid-pagination-utilities'

describe('resizePage', () => {
	it('moves to the page that holds the first row of the page before', () => {
		expect(resizePage({ pageIndex: 3, pageSize: 10 }, 25)).toEqual({ pageIndex: 1, pageSize: 25 })

		expect(resizePage({ pageIndex: 1, pageSize: 25 }, 10)).toEqual({ pageIndex: 2, pageSize: 10 })
	})

	it('starts at the first page to or from an unbounded size', () => {
		expect(resizePage({ pageIndex: 3, pageSize: 10 }, Infinity)).toEqual({
			pageIndex: 0,
			pageSize: Infinity,
		})

		expect(resizePage({ pageIndex: 2, pageSize: Infinity }, 10)).toEqual({
			pageIndex: 0,
			pageSize: 10,
		})
	})

	it('holds the size at 1 or more', () => {
		expect(resizePage({ pageIndex: 2, pageSize: 5 }, 0)).toEqual({ pageIndex: 10, pageSize: 1 })
	})
})
