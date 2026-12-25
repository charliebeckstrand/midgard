'use client'

import { useIntl } from '../../primitives/intl/context'
import { defineMessage } from '../../primitives/intl/intl-messages'
import type { MarkedRun } from './code-block-lines'

/** The marked lines of a block, such as "Marked lines: 2, 4 to 6". */
const markedLinesMessage = defineMessage<{ count: number; lines: string }>({
	id: 'ui.codeBlock.markedLines',
	defaultMessage: '{count, plural, one {Marked line: {lines}} other {Marked lines: {lines}}}',
	description:
		'The text that a screen reader reads before a block of code with marked lines, such as "Marked lines: 2, 4 to 6". The lines are a list of line numbers and ranges of line numbers.',
})

/** A run of two or more marked lines, such as "4 to 6". */
const lineRangeMessage = defineMessage<{ from: string; to: string }>({
	id: 'ui.codeBlock.lineRange',
	defaultMessage: '{from} to {to}',
	description:
		'A range of line numbers in a block of code, such as "4 to 6". It is an item of the list of marked lines.',
})

/**
 * The hidden text that names the marked lines of a `CodeBlock` for a screen
 * reader, because a band is only paint. The text is not selectable, so a
 * selection across the block does not copy it.
 *
 * @internal
 */
export function CodeBlockMarksText({ runs }: { runs: readonly MarkedRun[] }) {
	const intl = useIntl()

	// The numbers have no digit grouping, as the line numbers of the block have
	// none.
	const items = runs.map(({ from, to }) =>
		from === to
			? String(from)
			: intl.formatMessage(lineRangeMessage, { from: String(from), to: String(to) }),
	)

	return (
		<span className="sr-only select-none">
			{intl.formatMessage(markedLinesMessage, {
				count: runs.reduce((total, { from, to }) => total + to - from + 1, 0),
				lines: intl.formatList(items, { type: 'unit' }),
			})}
		</span>
	)
}
