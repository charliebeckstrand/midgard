'use client'

import { createContext } from '../../core/create-context'
import type { WysiwygAction, WysiwygToggleAction } from './types'

/**
 * What a {@link Wysiwyg} gives its parts, such as {@link WysiwygToolbar}.
 *
 * @internal
 */
export type WysiwygContextValue = {
	/** The id of the editable field, which the toolbar controls. */
	fieldId: string
	/** Whether the field takes no edit, because it is disabled or read-only. */
	locked: boolean
	/**
	 * The classes of the toolbar, which the surface of the field and
	 * `separated` set.
	 */
	toolbarClassName: string
	/**
	 * Subscribes to each new state of the editor. Before the editor loads, it
	 * subscribes to each change of the selection of the document.
	 */
	subscribe: (listener: () => void) => () => void
	/**
	 * Whether an action is on at the selection. Before the editor loads, the
	 * markup of the field and its selection give the state, as the editor gives
	 * it when it loads.
	 */
	isActive: (action: WysiwygAction) => boolean
	/**
	 * Whether an action is on at the start of the doc of the value, where the
	 * editor puts its caret. The server render and the hydration render have
	 * no markup to read, so they read this.
	 */
	isActiveAtStart: (action: WysiwygAction) => boolean
	/**
	 * Runs a toggle action on the selection. Before the editor loads, it starts
	 * the load, and the action runs when the editor comes.
	 */
	run: (action: WysiwygToggleAction) => void
	/**
	 * Whether a toggle action can run on the selection. Before the editor
	 * loads, each action can run, so a press starts the load.
	 */
	canRun: (action: WysiwygToggleAction) => boolean
	/**
	 * Runs a task now, or, before the editor loads, starts the load and runs
	 * the task when the editor comes.
	 */
	whenReady: (task: () => void) => void
	/**
	 * Adds the opener of a link dialog while its button is mounted. The link
	 * shortcut calls the opener of the last button that mounted, and goes on
	 * as a key with no button.
	 *
	 * @returns The release of the opener.
	 */
	registerLink: (open: () => void) => () => void
	/** The text and the URL of the selection, or of the link at a caret. */
	linkDraft: () => { text: string; href: string }
	/**
	 * Sets the text and the link of the selection, or of the link at a caret.
	 * An empty URL removes the link.
	 */
	setLink: (href: string, text: string) => void
	/**
	 * Marks the selection while the focus is in the link dialog, or removes
	 * the mark with `false`.
	 */
	holdSelection: (held: boolean) => void
	/** Whether the field has the focus. */
	fieldFocused: () => boolean
	/**
	 * Moves the focus to the field, and draws its selection at once. A plain
	 * focus of the element draws the selection of the editor some time later.
	 */
	focusField: () => void
}

export const [WysiwygContext, useWysiwyg] = createContext<WysiwygContextValue>('Wysiwyg')
