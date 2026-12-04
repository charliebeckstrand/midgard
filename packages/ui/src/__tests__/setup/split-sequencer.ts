import { relative } from 'node:path'
import { shuffle } from '@vitest/utils/helpers'
import { BaseSequencer, type TestSpecification } from 'vitest/node'

// The global setup `shard.ts` gives each test file the shard of the run. This
// module holds no declaration of the context, so a config can import it.

/**
 * The time of each test file in a recent run, in seconds, that the sequencer
 * deals by. `pnpm test:browser:times` writes it from the logs of a CI run.
 */
export type FileTimes = {
	/** The run of the CI workflow that gave the times. */
	run: number
	/** The time of each file that the table does not hold. */
	rest: number
	/**
	 * The time of each file, by the name of its project and its path from the
	 * root of the project, as `browser src/__tests__/browser/chart-prepaint.test.tsx`. A
	 * browser config runs one file in more than one instance, and each instance
	 * is a project with a time of its own.
	 */
	files: Readonly<Record<string, number>>
}

/** How the sequencer deals the files that it does not split. */
type Deal =
	| {
			/**
			 * The ends of the paths of the files that hold much more time than the
			 * other files, in the order to deal them.
			 */
			heavy: readonly string[]
	  }
	| {
			/** The time of each file in a recent run. */
			times: FileTimes
	  }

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
 * Deals `files` to `count` shards by their time. The longest file goes first,
 * each time to the shard with the least time so far. Two files with the same
 * time keep their order in `files`, and two shards with the same time take a
 * file in the order of their index. Thus each shard of a run computes the same
 * deal.
 *
 * @returns The files of each shard, by the index of the shard from 0.
 */
export function balancedShards<T>(
	files: readonly T[],
	count: number,
	time: (file: T) => number,
): T[][] {
	const shards = Array.from({ length: count }, () => ({ time: 0, files: [] as T[] }))

	for (const file of files.toSorted((a, b) => time(b) - time(a))) {
		const least = shards.reduce((min, shard) => (shard.time < min.time ? shard : min))

		least.time += time(file)

		least.files.push(file)
	}

	return shards.map((shard) => shard.files)
}

/**
 * Makes a sequencer for `--shard` that runs each file whose path ends in one
 * of `split` in each shard. Such a file holds more work than a shard can take
 * as a whole, so it reads the shard (`inject('shard')`) and does only its part.
 *
 * With `times`, the sequencer deals each other file by its time in a recent
 * run ({@link balancedShards}). A file that the table does not hold, such as a
 * new file, takes the time `rest`. A table from an older run still gives
 * shards of about the same time, because the times of most files change
 * little. Refresh the table when the time of a long file changes much, or
 * when a long file moves.
 *
 * With `heavy`, the sequencer deals each other file to one shard, in turn, in
 * the order of the paths. Vitest gives a file to a shard by the hash of its
 * path, so the work of a shard depends on chance. A family of long files, such
 * as the page smoke files of the docs, could land in one shard. In the order
 * of the paths, the files of a family are next to each other, so they go to
 * the shards in turn. Thus the shards take about the same time. A file whose
 * path ends in one of `heavy` holds much more time than the other files. The
 * sequencer deals these files first, in the order of `heavy`, so that two of
 * them go to the same shard only when each shard has one.
 *
 * A new file can move other files to another shard. Each shard keeps a module
 * cache of its own on CI. The shards import most of the same modules, so a
 * moved file misses only its own entries.
 *
 * A custom sequencer replaces the `RandomSequencer` that `sequence.shuffle`
 * selects. So with `shuffle`, this sequencer shuffles the files as that one
 * does, with the seed of the run.
 */
export function splitSequencer(
	split: readonly string[],
	deal: Deal = { heavy: [] },
): typeof BaseSequencer {
	const isSplit = (file: TestSpecification) => split.some((end) => file.moduleId.endsWith(end))

	/** The files of each shard, by the index of the shard from 0. */
	const dealt = (files: TestSpecification[], count: number): TestSpecification[][] => {
		if ('times' in deal) {
			const { rest, files: times } = deal.times

			return balancedShards(
				files.toSorted(byPath),
				count,
				(file) =>
					times[`${file.project.name} ${relative(file.project.config.root, file.moduleId)}`] ??
					rest,
			)
		}

		/** The place of a file in `heavy`, or -1 for a file that is not in it. */
		const weight = (file: TestSpecification) =>
			deal.heavy.findIndex((end) => file.moduleId.endsWith(end))

		const first = files
			.filter((file) => weight(file) >= 0)
			.toSorted((a, b) => weight(a) - weight(b) || byPath(a, b))

		const order = [...first, ...files.filter((file) => weight(file) < 0).toSorted(byPath)]

		return Array.from({ length: count }, (_, shard) =>
			order.filter((_file, at) => at % count === shard),
		)
	}

	return class SplitSequencer extends BaseSequencer {
		override async shard(files: TestSpecification[]): Promise<TestSpecification[]> {
			const { index, count } = this.ctx.config.shard ?? { index: 1, count: 1 }

			const mine =
				dealt(
					files.filter((file) => !isSplit(file)),
					count,
				)[index - 1] ?? []

			return [...files.filter(isSplit), ...mine]
		}

		override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
			const { shuffle: shuffled, seed } = this.ctx.config.sequence

			return shuffled ? shuffle(files, seed) : super.sort(files)
		}
	}
}
