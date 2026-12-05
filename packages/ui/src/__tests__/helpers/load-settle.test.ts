import { describe, expect, it } from 'vitest'

// The unit project shares one module registry across the cases of a worker. A
// load that a case starts and does not wait for must end in that case, or its
// readers render in a later case, outside `act` (`setup/index.ts`).
describe('a load that a case does not wait for', { shuffle: false }, () => {
	let module: typeof import('./slow-module') | null = null

	it('starts in its case', () => {
		void import('./slow-module').then((value) => {
			module = value
		})

		expect(module).toBeNull()
	})

	it('ends before the next case', () => {
		expect(module?.loaded).toBe(true)
	})
})
