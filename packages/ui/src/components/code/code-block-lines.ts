import type { CodeBlockProps } from './code-block'

// The lines of a `CodeBlock`: their numbers, and the runs that `markedLines`
// marks. The client and the server `CodeBlock` both read this module. It reads
// only the trimmed code, so the lines paint before the highlight arrives.

/** A run of marked lines, from the line `from` to the line `to`, both included. */
export type MarkedRun = { from: number; to: number }

/** The count of lines of `code`. An empty snippet has one line. */
export const lineCount = (code: string) => code.split('\n').length

/**
 * Resolves `markedLines` to runs, in the order of the lines. The runs stay
 * inside the lines of the block, and no two runs touch or overlap. Thus no
 * line gets two bands, and lines that follow each other get one band.
 */
export function resolveMarkedRuns(
	markedLines: NonNullable<CodeBlockProps['markedLines']>,
	count: number,
): MarkedRun[] {
	const sorted = markedLines
		.map((mark) => {
			const [from, to] = typeof mark === 'number' ? [mark, mark] : mark

			return { from: Math.max(from, 1), to: Math.min(to, count) }
		})
		.filter(({ from, to }) => from <= to)
		.sort((a, b) => a.from - b.from)

	const runs: MarkedRun[] = []

	for (const run of sorted) {
		const last = runs.at(-1)

		if (last && run.from <= last.to + 1) last.to = Math.max(last.to, run.to)
		else runs.push(run)
	}

	return runs
}
