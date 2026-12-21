'use client'

import type { RefObject } from 'react'
import { createContext } from '../../core/create-context'
import type { VariantProps } from '../../core/recipe/engine/types'
import type { k } from '../../recipes/kata/highlight'
import type { KeyedStore } from '../../utilities/keyed-store'
import type { HighlightRange } from './highlight-words'

/**
 * One {@link HighlightText} inside a {@link Highlight}: its text, the keys and
 * the places of its words, and its element, which gives its place in the
 * reading order.
 *
 * @internal
 */
export type HighlightLeaf = {
	readonly text: string
	readonly keys: readonly string[]
	/** The start and the end of each word in the text, which a speech reads. */
	readonly spans: readonly HighlightRange[]
	readonly node: RefObject<HTMLElement | null>
}

/** The shape of the mark of the lit word. */
export type HighlightVariant = NonNullable<VariantProps<typeof k>['variant']>

/** The color of the mark of the lit word. */
export type HighlightColor = NonNullable<VariantProps<typeof k>['color']>

/**
 * What a {@link Highlight} gives each {@link HighlightText} inside it.
 *
 * @internal
 */
export type HighlightContextValue = {
	/** Adds a leaf to the reading order, and returns the function that removes it. */
	register: (leaf: HighlightLeaf) => () => void
	/** The lit words of each leaf, as indexes of its own words. */
	store: KeyedStore<HighlightLeaf, HighlightRange | null>
	/** The root of the `Highlight`, whose size changes when its text wraps again. */
	root: RefObject<HTMLElement | null>
	/** The shape of the mark of the lit word. */
	variant: HighlightVariant
	/** The color of the mark of the lit word. */
	color: HighlightColor
}

const highlight = createContext<HighlightContextValue | null>('Highlight', { default: null })

/** The context of the nearest {@link Highlight}, or `null` outside one. @internal */
export const HighlightContext = highlight[0]

/** Reads the nearest {@link Highlight}, or `null` outside one. @internal */
export const useHighlight = highlight[1]
