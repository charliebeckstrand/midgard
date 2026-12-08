import { describe, expect, it } from 'vitest'
import { handOffExit } from '../../modules/chart/engine/use-chart-entry'

describe('handOffExit', () => {
	const exit = { opacity: 0 }

	it('gives the exit as is for no element', () => {
		expect(handOffExit(null, exit)).toBe(exit)
	})

	it('gives the exit as is where the browser has no getAnimations, as in jsdom', () => {
		const mark = document.createElement('div')

		expect(handOffExit(mark, exit)).toBe(exit)

		expect(mark.style.transition).toBe('')
	})
})
