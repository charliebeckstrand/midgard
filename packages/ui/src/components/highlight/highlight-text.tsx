'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { k } from '../../recipes/kata/highlight'
import type { HighlightLeaf } from './context'
import { useHighlight } from './context'
import { HighlightMark } from './highlight-mark'
import { splitWords, wordKeys, wordSpans } from './highlight-words'

/** Props for {@link HighlightText}. */
export type HighlightTextProps = Omit<ComponentProps<'span'>, 'children'> & {
	/** The text. Each of its words can light. */
	text: string
}

/**
 * A run of text inside a {@link Highlight}, with each word in a span of its
 * own, so that the word can light. Put it where the plain text goes, such as in
 * a `Text` or a `Heading`.
 *
 * @remarks The spans are inline and add no space, so the text wraps and copies
 * as the plain string does, and no glyph moves when a word lights. The spaces
 * and the punctuation stay outside the spans. The lit word takes `data-active`,
 * and holds the `Mark` of the `Highlight` under its text.
 * Inside a `Highlight`, a press on a word moves the media or the speech to it,
 * and a press on the lit word resets the read-along. Outside a `Highlight`, no word lights,
 * and a press does nothing.
 */
export function HighlightText({ text, className, ref, ...props }: HighlightTextProps) {
	const scope = useHighlight()

	const node = useRef<HTMLSpanElement>(null)

	const setRefs = useComposedRefs(node, ref)

	const parts = useMemo(() => splitWords(text), [text])

	const leaf = useMemo<HighlightLeaf>(
		() => ({ text, keys: wordKeys(parts), spans: wordSpans(parts), node }),
		[text, parts],
	)

	useLayoutEffect(() => scope?.register(leaf), [scope, leaf])

	const lit = useKeyedValue(scope?.store ?? null, leaf, null)

	// Inside a Highlight, a word takes a press ({@link Highlight}).
	const idle = scope ? k() : undefined

	const lighted = scope ? k({ variant: scope.variant, lit: true }) : undefined

	return (
		<span
			data-slot="highlight-text"
			{...props}
			ref={setRefs}
			className={cn(idle?.text, className) || undefined}
		>
			{parts.map((part) => {
				const { word } = part

				if (!word) return part.text

				const active = lit !== null && word.index >= lit[0] && word.index <= lit[1]

				return (
					<span
						key={word.index}
						data-slot="highlight-word"
						data-active={dataAttr(active)}
						className={active ? lighted?.base : idle?.base}
					>
						{/* Only a word inside a Highlight lights, so a lit word has a scope. */}
						{active && scope && (
							<HighlightMark variant={scope.variant} color={scope.color} root={scope.root} />
						)}
						{part.text}
					</span>
				)
			})}
		</span>
	)
}
