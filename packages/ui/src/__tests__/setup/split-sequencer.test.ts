// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { TestSpecification, Vitest } from 'vitest/node'
import { balancedShards, type FileTimes, splitSequencer } from './split-sequencer'

const ROOT = '/repo/packages/ui'

/** A test file of `project` at `path` from the root, with the fields that the sequencer reads. */
function makeFile(project: string, path: string): TestSpecification {
	return {
		moduleId: `${ROOT}/${path}`,
		project: { name: project, config: { root: ROOT } },
	} as unknown as TestSpecification
}

/** The files that shard `index` of `count` runs, as `<project> <path>`. */
async function shardFiles(
	sequencer: ReturnType<typeof splitSequencer>,
	files: TestSpecification[],
	index: number,
	count: number,
): Promise<string[]> {
	const ctx = { config: { shard: { index, count } } } as unknown as Vitest

	const mine = await new sequencer(ctx).shard(files)

	return mine.map((file) => `${file.project.name} ${file.moduleId.slice(ROOT.length + 1)}`)
}

describe('balancedShards', () => {
	it('gives each file to the shard with the least time so far, the longest file first', () => {
		const times: Record<string, number> = { a: 1, b: 9, c: 4, d: 4, e: 2 }

		expect(balancedShards(Object.keys(times), 2, (file) => times[file] ?? 0)).toEqual([
			['b', 'a'],
			['c', 'd', 'e'],
		])
	})

	it('keeps the order of the files and of the shards on a tie, so that each shard computes the same deal', () => {
		expect(balancedShards(['x', 'y', 'z', 'w'], 3, () => 1)).toEqual([['x', 'w'], ['y'], ['z']])
	})
})

describe('splitSequencer', () => {
	const files = [
		makeFile('browser', 'src/__tests__/browser/a.test.tsx'),
		makeFile('browser', 'src/__tests__/browser/b.test.tsx'),
		makeFile('forced-dark', 'src/__tests__/browser/forced/sweep.test.tsx'),
		makeFile('forced-light', 'src/__tests__/browser/forced/sweep.test.tsx'),
		makeFile('browser', 'src/__tests__/browser/new.test.tsx'),
		makeFile('browser', 'src/__tests__/browser/split.test.tsx'),
	]

	it('deals by the time of each file in its project, and gives a file out of the table the time rest', async () => {
		const times: FileTimes = {
			run: 1,
			rest: 1,
			files: {
				'browser src/__tests__/browser/a.test.tsx': 2,
				'browser src/__tests__/browser/b.test.tsx': 3,
				'forced-dark src/__tests__/browser/forced/sweep.test.tsx': 10,
				'forced-light src/__tests__/browser/forced/sweep.test.tsx': 9,
			},
		}

		const sequencer = splitSequencer(['split.test.tsx'], { times })

		// 10 and 9 go to the two shards. Then 3 goes to the second shard, and 2 and
		// the new file go to the first: 13 and 12.
		expect(await shardFiles(sequencer, files, 1, 2)).toEqual([
			'browser src/__tests__/browser/split.test.tsx',
			'forced-dark src/__tests__/browser/forced/sweep.test.tsx',
			'browser src/__tests__/browser/a.test.tsx',
			'browser src/__tests__/browser/new.test.tsx',
		])

		expect(await shardFiles(sequencer, files, 2, 2)).toEqual([
			'browser src/__tests__/browser/split.test.tsx',
			'forced-light src/__tests__/browser/forced/sweep.test.tsx',
			'browser src/__tests__/browser/b.test.tsx',
		])
	})

	it('deals the heavy files first, and then each file in turn in the order of the paths', async () => {
		const sequencer = splitSequencer(['split.test.tsx'], { heavy: ['forced/sweep.test.tsx'] })

		expect(await shardFiles(sequencer, files, 1, 2)).toEqual([
			'browser src/__tests__/browser/split.test.tsx',
			'forced-dark src/__tests__/browser/forced/sweep.test.tsx',
			'browser src/__tests__/browser/a.test.tsx',
			'browser src/__tests__/browser/new.test.tsx',
		])

		expect(await shardFiles(sequencer, files, 2, 2)).toEqual([
			'browser src/__tests__/browser/split.test.tsx',
			'forced-light src/__tests__/browser/forced/sweep.test.tsx',
			'browser src/__tests__/browser/b.test.tsx',
		])
	})
})
