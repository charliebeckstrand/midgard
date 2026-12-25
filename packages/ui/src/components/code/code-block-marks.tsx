import { k } from '../../recipes/kata/code'
import type { MarkedRun } from './code-block-lines'

// A static part, which the client and the server `CodeBlock` share. It reads
// no context, so the server `CodeBlock` renders it in a React Server Component.

/**
 * The bands of the marked lines of a `CodeBlock`, one for each run. The layer
 * does not scroll, so a band spans the frame at each scroll position. The code
 * does not wrap, so the height of a line is always `1lh`, and the margin of a
 * band is the lines between it and the band before it.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function CodeBlockMarks({ runs }: { runs: readonly MarkedRun[] }) {
	const slots = k()

	return (
		<div aria-hidden="true" className={slots.block.marks.layer}>
			{runs.map(({ from, to }, index) => (
				<div
					key={from}
					data-slot="code-block-mark"
					className={slots.block.marks.band}
					style={{
						marginTop: `${from - (runs[index - 1]?.to ?? 0) - 1}lh`,
						height: `${to - from + 1}lh`,
					}}
				/>
			))}
		</div>
	)
}
