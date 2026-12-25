import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import type { CodeBlockVariants } from '../../recipes/kata/code'
import { k } from '../../recipes/kata/code'
import type { CodeBlockProps } from './code-block'
import { CodeBlockCopy } from './code-block-copy'
import { lineCount, resolveMarkedRuns } from './code-block-lines'
import { CodeBlockMarks } from './code-block-marks'
import { CodeBlockMarksText } from './code-block-marks-text'

// A static part, which the client and the server `CodeBlock` share. It reads
// no context, so the server `CodeBlock` renders it in a React Server Component.

/**
 * The frame of a `CodeBlock`: the root `<div>`, the code that `children`
 * gives, and the CopyButton of `code` when `copy` is true. It also holds the
 * line numbers and the bands of the marked lines. The numbers and the bands read only `code`, so
 * they do not wait for the highlight.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function CodeBlockFrame({
	code,
	copy,
	size,
	lineNumbers,
	markedLines,
	className,
	children,
	...props
}: Omit<ComponentProps<'div'>, 'children'> & {
	code: string
	copy: boolean
	size: CodeBlockVariants['size'] | undefined
	lineNumbers: boolean
	markedLines: CodeBlockProps['markedLines']
	children: ReactNode
}) {
	const slots = k()

	const count = lineCount(code)

	const runs = markedLines ? resolveMarkedRuns(markedLines, count) : []

	const marked = runs.length > 0

	return (
		<div
			data-slot="code-block"
			data-density={size}
			className={cn(slots.block.base, marked && slots.block.marks.host, className)}
			{...props}
		>
			{marked && <CodeBlockMarksText runs={runs} />}
			{children}
			{/* The bands come after the canvas of the highlight in `children`, so they paint over it. */}
			{marked && <CodeBlockMarks runs={runs} />}
			{lineNumbers && (
				<div aria-hidden="true" data-slot="code-block-line-numbers" className={slots.block.numbers}>
					{Array.from({ length: count }, (_, index) => index + 1).join('\n')}
				</div>
			)}
			{copy && <CodeBlockCopy text={code} />}
		</div>
	)
}
