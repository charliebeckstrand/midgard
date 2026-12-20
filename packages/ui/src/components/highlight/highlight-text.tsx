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
import { splitWords, wordKeys } from './highlight-words'

// A run of a word up to and with a hyphen, where a line can break, or the
// last run of the word.
const RUN = /[^-]*-|[^-]+/g

/** The runs of `word` ({@link RUN}), each with its place in the word. */
function splitRuns(word: string): { text: string; at: number }[] {
	return [...word.matchAll(RUN)].map((match) => ({ text: match[0], at: match.index }))
}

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
 * as the plain string does, and no glyph moves when a word lights. The spaces and the punctuation stay outside
 * the spans. The lit word takes `data-active`. Outside a `Highlight`, no word
 * lights.
 */
export function HighlightText({ text, ref, ...props }: HighlightTextProps) {
	const scope = useHighlight()

	const node = useRef<HTMLSpanElement>(null)

	const setRefs = useComposedRefs(node, ref)

	const parts = useMemo(() => splitWords(text), [text])

	const leaf = useMemo<HighlightLeaf>(() => ({ keys: wordKeys(parts), node }), [parts])

	useLayoutEffect(() => scope?.register(leaf), [scope, leaf])

	const lit = useKeyedValue(scope?.store ?? null, leaf, null)

	return (
		<span data-slot="highlight-text" {...props} ref={setRefs}>
			{parts.map((part) => {
				const { word } = part

				if (!word) return part.text

				const active = lit !== null && word.index >= lit[0] && word.index <= lit[1]

				const runs = splitRuns(part.text)

				return (
					<span
						key={word.index}
						data-slot="highlight-word"
						data-active={dataAttr(active)}
						className={active ? cn(k.lit, runs.length === 1 && k.fill) : undefined}
					>
						{runs.length === 1
							? part.text
							: runs.map((run) => (
									<span key={run.at} className={active ? cn(k.fill) : undefined}>
										{run.text}
									</span>
								))}
					</span>
				)
			})}
		</span>
	)
}
