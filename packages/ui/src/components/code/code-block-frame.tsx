import type { ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import type { CodeBlockVariants } from '../../recipes/kata/code'
import { k } from '../../recipes/kata/code'
import { CodeBlockCopy } from './code-block-copy'

// A static part, which the client and the server `CodeBlock` share. It reads
// no context, so the server `CodeBlock` renders it in a React Server Component.

/**
 * The frame of a `CodeBlock`: the root `<div>`, the code that `children`
 * gives, and the CopyButton of `code` when `copy` is true.
 *
 * @remarks Static leaf: renders in React Server Components.
 * @internal
 */
export function CodeBlockFrame({
	code,
	copy,
	size,
	className,
	children,
	...props
}: Omit<ComponentProps<'div'>, 'children'> & {
	code: string
	copy: boolean
	size: CodeBlockVariants['size'] | undefined
	children: ReactNode
}) {
	return (
		<div
			data-slot="code-block"
			data-density={size}
			className={cn(k().block.base, className)}
			{...props}
		>
			{children}
			{copy && <CodeBlockCopy text={code} />}
		</div>
	)
}
