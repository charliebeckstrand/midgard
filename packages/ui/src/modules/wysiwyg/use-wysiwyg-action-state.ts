'use client'

import { useSyncExternalStore } from 'react'
import { useWysiwyg } from './context'
import type { WysiwygAction } from './types'

/** The server render has no editor, so each action can run. @internal */
const serverOpen = () => true

/**
 * The state of an action at the selection: whether it is on (`active`), and
 * whether the selection can take it (`open`). A toolbar button and a row of
 * the More menu read it.
 *
 * @remarks The state comes from a store of the editor, so a keystroke renders
 * only the parts whose state changed. The server render and the hydration
 * render read the start of the doc, where the editor puts its caret, and each
 * action is open there.
 * @internal
 */
export function useWysiwygActionState(action: WysiwygAction): { active: boolean; open: boolean } {
	const { subscribe, isActive, canRun } = useWysiwyg()

	const active = useSyncExternalStore(
		subscribe,
		() => isActive(action),
		() => isActive(action),
	)

	const open = useSyncExternalStore(subscribe, () => canRun(action), serverOpen)

	return { active, open }
}
