'use client'

import type { ComponentProps } from 'react'
import { Fragment, memo } from 'react'
import { Toolbar, ToolbarGroup, ToolbarSeparator } from '../../components/toolbar'
import { cn } from '../../core/cn'
import { useMediaQuery } from '../../hooks/use-media-query'
import { keepFocusOnPress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { PHONE_QUERY } from '../../utilities/media-query'
import { useWysiwyg } from './context'
import type { WysiwygAction } from './types'
import { WysiwygActionButton } from './wysiwyg-action-button'
import type { WysiwygActionGroup } from './wysiwyg-actions'
import {
	WYSIWYG_ACTIONS,
	wysiwygActions,
	wysiwygGroupMessages,
	wysiwygMessages,
} from './wysiwyg-actions'
import { WysiwygLinkButton } from './wysiwyg-link-button'
import { WysiwygMoreMenu } from './wysiwyg-more-menu'

/**
 * Props for {@link WysiwygToolbar}. The native props go to the row of the
 * toolbar, which holds the toolbar.
 */
export type WysiwygToolbarProps = Omit<ComponentProps<'div'>, 'aria-label'> & {
	/**
	 * The actions of the toolbar, in the order given. A separator goes where
	 * the list changes from one group to the next: text (`bold`, `italic`,
	 * `strike`), headings (`heading1`, `heading2`, `heading3`), lists
	 * (`bulletList`, `orderedList`), references (`link`, `quote`), and code
	 * (`code`, `codeBlock`). The default is each {@link WysiwygAction}, in that
	 * order.
	 * @defaultValue WYSIWYG_ACTIONS
	 */
	actions?: readonly WysiwygAction[]
	/**
	 * What the toolbar does with the groups that its row cannot hold. With
	 * `true`, the toolbar is one row, and they wait behind a More button. With
	 * `false`, they wrap onto more rows, and each button shows.
	 * @defaultValue true
	 */
	collapse?: boolean
	/**
	 * Names the toolbar, and not the row that holds it.
	 * @defaultValue `'Formatting'`, in the language of the reader.
	 */
	'aria-label'?: string
}

/**
 * The actions in groups: each run of actions of one {@link WysiwygActionGroup}.
 *
 * @internal
 */
function actionGroups(actions: readonly WysiwygAction[]) {
	const groups: { group: WysiwygActionGroup; actions: WysiwygAction[] }[] = []

	for (const action of actions) {
		const { group } = wysiwygActions[action]

		const last = groups.at(-1)

		if (last?.group === group) last.actions.push(action)
		else groups.push({ group, actions: [action] })
	}

	return groups
}

/**
 * The group of a child of the toolbar. The children are each group, with a
 * separator between two groups, so group `n` is child `2n`.
 *
 * @internal
 */
function groupIndex(child: number) {
	return Math.ceil(child / 2)
}

/**
 * The formatting toolbar of a {@link Wysiwyg}. Give it as a child of the
 * Wysiwyg, and it renders in the row above the field, or above the frame with
 * `separated` on the Wysiwyg. `actions` sets which buttons it shows.
 *
 * Each text, heading, and block action is a toggle button with
 * `aria-pressed`, which shows whether the action is on at the selection. A
 * heading level is on while each text block of the selection is a heading of
 * that level. A press on it then makes the blocks paragraphs, and a press on
 * another level gives them that level. The keys `$mod+Alt+1` to `$mod+Alt+3`
 * do the same as the buttons, and `$mod+Alt+0` makes paragraphs. Link opens a
 * dialog with a text field and a URL field. The text field holds the selected
 * text, and Apply links it, or puts the text and the link in at the caret.
 * A new web address with no scheme, such as `example.com`, gets `https://`,
 * and an email address gets `mailto:`. A relative URL stays as it is.
 * Each button has a tooltip with its name, and its shortcut is in
 * `aria-keyshortcuts`.
 *
 * By default (`collapse`), the toolbar is always one row (`Toolbar` with
 * `overflow="more"`). The groups that the row cannot hold wait behind a More
 * button at the end of the row, from the last group back, so the order of
 * `actions` is their priority. A press on More shows them after a Back button,
 * in the same row, so the field does not move. A press on one of them runs it
 * and keeps that page. Back and Escape show the page before. With
 * `collapse={false}`, the groups wrap onto more rows (`overflow="wrap"`), so
 * each button shows, and the field moves down by the height of each new row.
 *
 * On a coarse pointer, each button is 44 px square, the size of a touch
 * target. On a phone, More opens a menu in place of the next page, because
 * few 44 px buttons fit on the row. The menu lists each action that the row
 * cannot hold, with its glyph and its name. A toggle action is a checkbox row,
 * checked while the action is on, and an action that the selection cannot
 * take is disabled. A press of More or of a row keeps the focus in the field,
 * so the virtual keyboard stays open.
 *
 * @remarks The toolbar has `role="toolbar"`, one Tab stop, and arrow keys
 * between its buttons, and `aria-controls` points at the field. Each run of
 * one group is a `group` with the name of the group, such as "Lists", in the
 * language of the reader. A press on a button does not move the focus, so the
 * selection stays in the field and the virtual keyboard stays open. An
 * action that the selection cannot take is disabled, such as a code block in
 * the first block of a list item. The buttons are ready from the first
 * paint. A press before the editor loads starts the load, and the action runs
 * when the
 * editor comes: a toggle action runs on the selection, and the link dialog
 * opens. While the field is disabled or read-only, the toolbar is `inert`: it
 * has no Tab stop, it takes no press, and it opens no tooltip. The toolbar is
 * memoized: it renders again when its props change, or when the state of the
 * field that it shows changes. An edit in a controlled field thus does not
 * render each button again.
 */
export const WysiwygToolbar = memo(function WysiwygToolbar({
	actions = WYSIWYG_ACTIONS,
	collapse = true,
	'aria-label': ariaLabel,
	className,
	...props
}: WysiwygToolbarProps) {
	const { fieldId, locked, toolbarClassName } = useWysiwyg()

	const intl = useIntl()

	// More pages on a wide screen or a fine pointer. On a phone it opens a menu,
	// because a 44 px button leaves room for few actions on the row.
	const phone = useMediaQuery(PHONE_QUERY)

	const groups = actionGroups(actions)

	// The Toolbar takes `more` only on a plain horizontal toolbar, so each value
	// is its own type.
	const overflow = collapse
		? ({
				overflow: 'more',
				moreMenu: phone
					? (first: number) => (
							<WysiwygMoreMenu
								groups={groups.slice(groupIndex(first)).map((group) => group.actions)}
							/>
						)
					: undefined,
			} as const)
		: ({ overflow: 'wrap' } as const)

	return (
		<div
			{...props}
			data-slot="wysiwyg-toolbar"
			// The row takes the affix step, one below the field, as the buttons of
			// the actions row do. The margin of a bare toolbar takes the step too.
			data-density="slot"
			className={cn(toolbarClassName, className)}
		>
			<Toolbar
				aria-label={ariaLabel ?? intl.formatMessage(wysiwygMessages.toolbar)}
				aria-controls={fieldId}
				{...overflow}
				inert={locked}
				onMouseDown={keepFocusOnPress}
			>
				{groups.map((group, index) => (
					<Fragment key={group.actions.join(' ')}>
						{index > 0 && <ToolbarSeparator />}
						<ToolbarGroup aria-label={intl.formatMessage(wysiwygGroupMessages[group.group])}>
							{group.actions.map((action) =>
								action === 'link' ? (
									<WysiwygLinkButton key={action} />
								) : (
									<WysiwygActionButton key={action} action={action} />
								),
							)}
						</ToolbarGroup>
					</Fragment>
				))}
			</Toolbar>
		</div>
	)
})
