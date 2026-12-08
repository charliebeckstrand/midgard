import { shuffle } from '@vitest/utils/helpers'
import type { TestSpecification } from 'vitest/node'
import { BaseSequencer } from 'vitest/node'

// The global setup `shard.ts` gives each test file the shard of the run. This
// module holds no declaration of the context, so a config can import it.

/**
 * Orders two files by path, and two runs of one file by the name of the
 * project, so that each shard sees the same order. A browser config runs one
 * file in more than one instance, and each instance is a project.
 */
function byPath(a: TestSpecification, b: TestSpecification): number {
	if (a.moduleId !== b.moduleId) return a.moduleId < b.moduleId ? -1 : 1

	if (a.project.name === b.project.name) return 0

	return a.project.name < b.project.name ? -1 : 1
}

/**
 * Makes a sequencer for `--shard` that runs each file whose path ends in one
 * of `split` in each shard. Such a file holds more work than a shard can take
 * as a whole, so it reads the shard (`inject('shard')`) and does only its part.
 *
 * The sequencer deals each other file to one shard, in turn, in the order of
 * the paths. Vitest gives a file to a shard by the hash of its path, so the
 * work of a shard depends on chance. A family of long files, such as the page
 * smoke files of the docs, could land in one shard. In the order of the paths,
 * the files of a family are next to each other, so they go to the shards in
 * turn. Thus the shards take about the same time.
 *
 * A new file moves each file after it to the next shard. Each shard keeps a
 * module cache of its own on CI. The shards import most of the same modules,
 * so a moved file misses only its own entries.
 *
 * A file whose path ends in one of `heavy` holds much more time than the other
 * files. The sequencer deals these files first, in the order of `heavy`, so
 * that two of them go to the same shard only when each shard has one. Then it
 * deals the other files in the order of their paths.
 *
 * A custom sequencer replaces the `RandomSequencer` that `sequence.shuffle`
 * selects. So with `shuffle`, this sequencer shuffles the files as that one
 * does, with the seed of the run.
 */
export function splitSequencer(
	split: readonly string[],
	heavy: readonly string[] = [],
): typeof BaseSequencer {
	const isSplit = (file: TestSpecification) => split.some((end) => file.moduleId.endsWith(end))

	/** The place of a file in `heavy`, or -1 for a file that is not in it. */
	const weight = (file: TestSpecification) => heavy.findIndex((end) => file.moduleId.endsWith(end))

	return class SplitSequencer extends BaseSequencer {
		override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
			const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 }

			const dealt = files.filter((file) => !isSplit(file))

			const first = dealt
				.filter((file) => weight(file) >= 0)
				.toSorted((a, b) => weight(a) - weight(b) || byPath(a, b))

			const mine = [...first, ...dealt.filter((file) => weight(file) < 0).toSorted(byPath)].filter(
				(_, at) => at % count === index - 1,
			)

			return [...files.filter(isSplit), ...mine]
		}

		override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
			const { shuffle: shuffled, seed } = this.ctx.config.sequence

			return shuffled ? shuffle(files, seed) : super.sort(files)
		}
	}
}
