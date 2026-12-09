import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { cn } from '../../core/cn'
import type { CodeBlockVariants } from '../../recipes/kata/code'
import { k } from '../../recipes/kata/code'
import { CodeBlockCopy } from './code-block-copy'
import { CodeBlockRegion } from './code-block-region'
import type { SnippetHighlight } from './code-snippet'

// The static parts of a `CodeBlock`, which the client and the server
// `CodeBlock` share. They read no context, so the server `CodeBlock` renders
// them in React Server Components.

/**
 * The frame of a `CodeBlock`: the root `<div>`, the code that `children`
 * gives, and the CopyButton of `code` when `copy` is true.
 *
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

/**
 * The code of a `CodeBlock`: the canvas of the theme of `highlight`, and the
 * scroll region with the markup or the plain code. With no highlight, the
 * frame under it paints the canvas of the default theme.
 *
 * @internal
 */
export function CodeBlockContent({
	code,
	lang,
	label,
	highlight: current,
}: {
	code: string
	lang: string | undefined
	label: string | undefined
	highlight: SnippetHighlight | null
}) {
	const slots = k()

	const highlight = current?.highlight

	return (
		<>
			{highlight && (
				<span
					aria-hidden="true"
					// The CopyButton reads the type of the theme from this attribute.
					data-canvas={highlight.type}
					className={slots.block.canvas}
					// With no background in the theme, the canvas of the default theme shows.
					style={highlight.bg ? ({ '--code-canvas': highlight.bg } as CSSProperties) : undefined}
				/>
			)}
			<CodeBlockRegion lang={lang} label={label}>
				{current ? (
					<div
						// The key gives each snippet its own element. A switch between two
						// cached snippets thus replaces the child, and the scroll region measures
						// again. An update in place can keep the size of each box, so no resize
						// reports a new line width.
						key={current.key}
						// biome-ignore lint/security/noDangerouslySetInnerHtml: the markup is Shiki output or primed markup that the app trusts
						dangerouslySetInnerHTML={{ __html: current.highlight.html }}
					/>
				) : (
					<pre className={slots.block.fallback} tabIndex={-1}>
						<code>{code}</code>
					</pre>
				)}
			</CodeBlockRegion>
		</>
	)
}
