'use client'

import type { ComponentProps } from 'react'
import { useSyncExternalStore } from 'react'
import { IconButton } from '../../components/icon-button'
import { useApplePlatform } from '../../hooks/use-apple-platform'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { useWysiwyg } from './context'
import type { WysiwygAction } from './types'
import { shortcutAria, wysiwygActions } from './wysiwyg-actions'

/** The server render has no editor, so each action can run. @internal */
const serverOpen = () => true

/** Props for {@link WysiwygActionButton}. @internal */
type WysiwygActionButtonProps = { action: WysiwygAction } & Omit<
	ComponentProps<'button'>,
	'aria-label' | 'aria-pressed' | 'children' | 'color' | 'disabled' | 'prefix' | 'type'
> & { 'data-slot'?: string }

/**
 * A button of a {@link WysiwygToolbar}: the glyph, the name, and the shortcut
 * of its action, from the action table. The tooltip shows the name only. The
 * button is on while the action is on at the selection.
 *
 * A toggle action has `aria-pressed`, and a press runs it. A heading level is
 * on while each text block of the selection is a heading of that level, and a
 * press when it is on makes the blocks paragraphs. An action that the
 * selection cannot take is disabled. Examples are a heading level or a code
 * block in the first block of a list item, a list in a heading, and a mark in
 * a code block. Before the editor loads, the markup of the field gives the state.
 * The link button opens a dialog, so it is not a toggle, and the `onClick` of
 * the caller handles the press. Link is on while the selection is in a link.
 *
 * The button looks and works the same before the editor loads. A press then
 * starts the load, and the action runs when the editor comes.
 *
 * @remarks The pressed state comes from a store of the editor, so a keystroke
 * renders only the buttons whose state changed. The shortcut in
 * `aria-keyshortcuts` names Command on Apple platforms and Control elsewhere.
 * The server render names Command.
 * @internal
 */
export function WysiwygActionButton({ action, onClick, ...props }: WysiwygActionButtonProps) {
	const { locked, subscribe, isActive, run, canRun } = useWysiwyg()

	const intl = useIntl()

	// The server render and the hydration render name the keys of an Apple platform.
	const apple = useApplePlatform()

	// The server render and the hydration render read the same state: the
	// start of the doc, where the editor puts its caret.
	const active = useSyncExternalStore(
		subscribe,
		() => isActive(action),
		() => isActive(action),
	)

	const { message, icon, shortcut } = wysiwygActions[action]

	// The link dialog can always open, so only a toggle action reads the
	// selection.
	const open = useSyncExternalStore(
		subscribe,
		() => action === 'link' || canRun(action),
		serverOpen,
	)

	const label = intl.formatMessage(message)

	const shared = {
		'data-slot': 'wysiwyg-action',
		...props,
		'data-action': action,
		variant: 'bare',
		lockable: false,
		tooltip: true,
		'aria-keyshortcuts': shortcut && shortcutAria(shortcut, apple),
		'aria-label': label,
		icon: <Glyph icon={icon} />,
		disabled: locked || !open,
	} as const

	// Link opens a dialog, so it is not a toggle, and the `onClick` of the caller
	// handles the press. It shows the held-down wash while the selection is in a
	// link.
	if (action === 'link') return <IconButton {...shared} active={active} onClick={onClick} />

	// The editor holds the state, so the toggle is controlled, and a press runs the action.
	return <IconButton {...shared} pressed={active} onClick={() => run(action)} />
}
