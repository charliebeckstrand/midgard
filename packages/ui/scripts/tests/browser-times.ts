/**
 * Writes the time of each file of the browser suite in one CI run to
 * `src/__tests__/setup/browser-times.json`. The sequencer of the browser suite
 * deals the files to the shards by these times (`split-sequencer.ts`).
 *
 * Give the id of a run of the CI workflow, which is the number after
 * `/actions/runs/` in the link of the run:
 *
 * ```sh
 * pnpm test:browser:times 47299877481
 * ```
 *
 * The script reads the logs of the `browser` jobs of the run through the
 * GitHub CLI, so `gh` must be signed in. Each job runs one shard, and its log
 * gives the time of each file of the shard on the line of the file.
 *
 * The table holds each file that took at least {@link LISTED} seconds. Most
 * files take much less time, and their times move with the load of the runner
 * more than with their cases. Thus the table gives these files one time, the
 * median of their times (`rest`). A short table also changes less when it is
 * written again.
 */

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'
import type { FileTimes } from '../../src/__tests__/setup/split-sequencer.ts'

/** The least time, in seconds, of a file that the table holds by name. */
const LISTED = 1

const output = join(import.meta.dirname, '..', '..', 'src/__tests__/setup/browser-times.json')

/**
 * The line of a file in the log of a shard, with no color codes: the mark of
 * its result, its project, its path, its count of cases, and its time.
 */
const FILE_LINE =
	/[✓×❯]\s+(\S+)\s+(src\/__tests__\/browser\/\S+\.test\.tsx?)\s+\(\d+ tests?[^)]*\)\s+(\d+)ms/

/** The output of a call of the GitHub API through `gh`. */
function readApi(path: string): string {
	return execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
}

/** The median of `values`, which must not be empty. */
function median(values: readonly number[]): number {
	const sorted = values.toSorted((a, b) => a - b)

	const middle = Math.floor(sorted.length / 2)

	return sorted.length % 2 === 1
		? (sorted[middle] ?? 0)
		: ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2
}

/** A time in seconds, to one decimal, so that a small change of a time changes no line. */
const toSeconds = (ms: number) => Math.round(ms / 100) / 10

/**
 * The time of each file in the logs, in milliseconds, by the name of its
 * project and its path.
 */
function parseFileTimes(logs: readonly string[]): Map<string, number> {
	const times = new Map<string, number>()

	for (const log of logs) {
		for (const line of stripVTControlCharacters(log).split('\n')) {
			const match = FILE_LINE.exec(line)

			if (match) times.set(`${match[1]} ${match[2]}`, Number(match[3]))
		}
	}

	return times
}

/** The table of the times, from the time of each file in milliseconds. */
function buildFileTimes(run: number, times: ReadonlyMap<string, number>): FileTimes {
	const listed = [...times].filter(([, ms]) => ms >= LISTED * 1000)

	const others = [...times.values()].filter((ms) => ms < LISTED * 1000)

	return {
		run,
		rest: others.length > 0 ? Math.round(median(others)) / 1000 : 0,
		files: Object.fromEntries(
			listed.toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([key, ms]) => [key, toSeconds(ms)]),
		),
	}
}

const run = Number(process.argv[2])

if (!Number.isInteger(run) || run <= 0) {
	throw new Error('Give the id of a run of the CI workflow: pnpm test:browser:times <run>')
}

const { jobs } = JSON.parse(
	readApi(`repos/{owner}/{repo}/actions/runs/${run}/jobs?per_page=100`),
) as { jobs: { id: number; name: string }[] }

const shards = jobs.filter((job) => job.name.startsWith('browser ('))

if (shards.length === 0) throw new Error(`Run ${run} has no browser job`)

const times = parseFileTimes(
	shards.map((job) => readApi(`repos/{owner}/{repo}/actions/jobs/${job.id}/logs`)),
)

if (times.size === 0) throw new Error(`The browser jobs of run ${run} give no time of a file`)

writeFileSync(output, `${JSON.stringify(buildFileTimes(run, times), null, '\t')}\n`)

console.log(`${times.size} files from ${shards.length} browser jobs of run ${run}`)
