// @vitest-environment node

import { expect, it } from 'vitest'
import type { TestSpecification, Vitest } from 'vitest/node'
import config from '../../../vitest.browser.config.ts'

function makeFile(name: string, path: string) {
	return {
		project: { name },
		moduleId: `/src/__tests__/browser/${path}.test.tsx`,
	} as TestSpecification
}

it('puts the two focus sweeps, the chart tier test and the drawer swipe on separate shards', async () => {
	const Sequencer = config.test?.sequence?.sequencer

	if (!Sequencer) throw new Error('The browser suite has no sequencer')

	// The coarse test has the same file name. Only the regular test takes a long time.
	const coarse = makeFile('coarse', 'coarse/chart-first-paint-tier')
	const files = [
		makeFile('forced-dark', 'forced/focus-sweep'),
		makeFile('forced-light', 'forced/focus-sweep'),
		makeFile('browser', 'chart-first-paint-tier'),
		coarse,
		makeFile('motion', 'motion/drawer-swipe'),
	]

	for (const index of [1, 2, 3, 4]) {
		const runner = new Sequencer({ config: { shard: { index, count: 4 } } } as Vitest)
		const shard = await runner.shard(files)

		expect(shard.filter((spec) => spec !== coarse)).toHaveLength(1)
	}
})
