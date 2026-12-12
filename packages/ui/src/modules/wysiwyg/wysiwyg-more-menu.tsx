'use client'

import { Fragment } from 'react'
import { MenuItem, MenuSeparator } from '../../components/menu'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { useWysiwyg } from './context'
import type { WysiwygAction } from './types'
import { useWysiwygActionState } from './use-wysiwyg-action-state'
import { wysiwygActions } from './wysiwyg-actions'

/** Props for {@link WysiwygMoreMenu}. @internal */
type WysiwygMoreMenuProps = {
	/** The groups of actions that the row of the toolbar cannot hold, in order. */
	groups: readonly (readonly WysiwygAction[])[]
}

/**
 * The rows of the More menu of a {@link WysiwygToolbar} on a phone: each
 * action that the row cannot hold, with its glyph and its name, and a
 * separator between two groups. A toggle action is a `menuitemcheckbox` that
 * is checked while the action is on. An action that the selection cannot
 * take is disabled, as its button is. Link opens the link dialog.
 *
 * @internal
 */
export function WysiwygMoreMenu({ groups }: WysiwygMoreMenuProps) {
	return groups.map((group, index) => (
		<Fragment key={group.join(' ')}>
			{index > 0 && <MenuSeparator />}
			{group.map((action) => (
				<WysiwygMoreRow key={action} action={action} />
			))}
		</Fragment>
	))
}

/** A row of the More menu for one action. @internal */
function WysiwygMoreRow({ action }: { action: WysiwygAction }) {
	const { locked, run, openLink } = useWysiwyg()

	const intl = useIntl()

	const { active, open } = useWysiwygActionState(action)

	const { message, icon } = wysiwygActions[action]

	const link = action === 'link'

	return (
		<MenuItem
			data-action={action}
			checked={link ? undefined : active}
			disabled={locked || !open}
			onAction={() => (link ? openLink() : run(action))}
		>
			<Glyph icon={icon} />
			{intl.formatMessage(message)}
		</MenuItem>
	)
}
