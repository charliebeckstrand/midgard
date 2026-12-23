// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useLeaving } from '../auth/use-leaving'
import { renderKeptPage } from './helpers/kept-page'

describe('useLeaving', () => {
	it('holds the form until the page hides, and frees it for a return', () => {
		const { result, leave, comeBack } = renderKeptPage(useLeaving)

		const go = vi.fn()

		act(() => result.current[1](go))

		expect(go).toHaveBeenCalledOnce()

		expect(result.current[0]).toBe(true)

		leave()

		comeBack()

		expect(result.current[0]).toBe(false)
	})
})
