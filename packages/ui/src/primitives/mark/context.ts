'use client'

import { use, useCallback } from 'react'
import { createContext } from '../../core/create-context'
import { dataAttr } from '../../core/data-attr'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import type { MarkMotion } from './mark-springs'
import type { MarkAxis, MarkScopeState } from './mark-travel'

/**
 * The travel scope that a `MarkScope` opens: the state of its handoffs, the
 * axis of the travel, whether its marks move, and whether they follow a flow
 * of text.
 *
 * @internal
 */
export type MarkScopeContextValue = {
	state: MarkScopeState
	axis: MarkAxis
	animate: boolean
	/** Whether the marks follow a flow of text (`MarkScope` `flow`). */
	flow: boolean
}

/** The scope of a mark outside each `MarkScope`: one scope for all of them. */
const GLOBAL_SCOPE: MarkScopeContextValue = {
	state: { handoffs: [] },
	axis: undefined,
	animate: true,
	flow: false,
}

/**
 * The scope of the marks of one group of items. `MarkScope` gives it, and
 * `useMarkScope` reads it.
 *
 * @internal
 */
export const [MarkScopeContext, useMarkScope] = createContext<MarkScopeContextValue>('MarkScope', {
	default: GLOBAL_SCOPE,
})

/**
 * The Mark motion setting of the app: the most motion that a mark takes.
 * `AppearanceProvider` gives it, and it is `'default'` outside one.
 *
 * @internal
 */
export const [MarkMotionContext] = createContext<MarkMotion>('MarkMotion', {
	default: 'default',
})

/**
 * The speed of each mark motion inside it, as a share of the normal speed.
 * At `1`, the travel and the dip of a press play at their normal speed. At
 * `0.25`, they play at a quarter of it. Only the time changes, so each frame
 * of a motion is the same at each speed. The docs give it, so that a reader
 * can see a travel slowly.
 *
 * @internal
 */
export const [MarkSpeedContext, useMarkSpeed] = createContext<number>('MarkSpeed', { default: 1 })

/**
 * A function that gives how the marks of the nearest `MarkScope` move now:
 * `'none'` in a scope with `animate` off, and else the Mark motion setting of
 * the app. Under reduced motion, the setting `'default'` gives `'reduced'`,
 * so a mark dissolves and does not travel. The setting `'none'` stays. Call it
 * in a ref, an effect, or an event handler, not in the render.
 *
 * @internal
 */
export function useMarkMotionReader(): () => MarkMotion {
	const setting = use(MarkMotionContext)

	const { animate } = useMarkScope()

	const readReducedMotion = usePrefersReducedMotionReader()

	return useCallback(() => {
		if (!animate) return 'none'

		return setting === 'default' && readReducedMotion() ? 'reduced' : setting
	}, [animate, readReducedMotion, setting])
}

/** The attributes of a label of a mark scope (`useMarkLabel`). */
export type MarkLabelProps = {
	'data-mark-ink': string | undefined
	'data-marked': ReturnType<typeof dataAttr>
}

/**
 * The attributes of the label of an item of the nearest `MarkScope`. The
 * attributes are the id of the scope as `data-mark-ink`, and `data-marked`
 * while the item holds the mark. A host gives them to each label whose ink
 * changes on the wash of its mark. The host gives that ink with
 * `data-marked`. While a mark of the scope travels, the ink of each label
 * near its route splits at the edge of the mark (`splitInk`). Outside a
 * `MarkScope`, no label splits, so `data-mark-ink` is `undefined`.
 *
 * @internal
 */
export function useMarkLabel(marked: boolean | undefined): MarkLabelProps {
	return { 'data-mark-ink': useMarkScope().state.ink, 'data-marked': dataAttr(marked) }
}
