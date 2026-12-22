'use client'

import { Check } from 'lucide-react'
import type { ComponentProps, KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { Glyph } from '../../primitives/glyph/glyph'
import { inertLinkProps } from '../../primitives/link/link-inert'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Polymorphic } from '../../primitives/polymorphic'
import { k } from '../../recipes/kata/menu'
import { useMenuActions, useMenuSubLevel } from './context'
import {
	handleMenuItemClick,
	handleMenuItemKeyDown,
	handleMenuLinkKeyDown,
} from './menu-item-utilities'
import { useMenuRowPointer } from './use-menu-row-pointer'

/** The slots of a row of the menu. */
const row = k.item()

type MenuItemBaseProps = {
	/**
	 * Disables the item, so that it cannot be selected.
	 * @defaultValue false
	 */
	disabled?: boolean
	className?: string
	children?: ReactNode
	/**
	 * Fires when the reader selects the item (click or Enter/Space), before the
	 * menu closes.
	 */
	onAction?: () => void
	/**
	 * Makes the row a toggle: a `menuitemcheckbox` whose `aria-checked` is
	 * this value. A check mark at the end of the row shows the checked state.
	 * Leave it out for a plain action row.
	 * @defaultValue No toggle: a plain `menuitem`.
	 */
	checked?: boolean
	/**
	 * Closes the menu after `onAction`. A static menu never closes, so there it
	 * closes only the submenus around the row. Set `false` for a row that
	 * toggles state the reader keeps adjusting.
	 * @defaultValue true
	 */
	closeOnAction?: boolean
}

/** Props for {@link MenuItem}: a base set plus polymorphic `<button>`/anchor attributes; `href` switches it to a link. */
// Href discrimination comes from the shared PolymorphicProps. Rendered custom:
// carries role, roving tabindex, and keyboard activation; a disabled link
// degrades to an inert non-anchor `<span>`, a disabled button to an
// `aria-disabled` `<button>`.
export type MenuItemProps = MenuItemBaseProps & PolymorphicProps<'button', keyof MenuItemBaseProps>

/**
 * Selectable `role="menuitem"`, or `menuitemcheckbox` with `checked`. Renders an anchor when `href` is set (keeping
 * middle-click and open-in-new-tab working), a `<button>` otherwise. A disabled
 * link degrades to an inert `<span>`; a disabled button stays a `<button>` with
 * `aria-disabled`. Fires `onAction` and closes the menu on click or Enter/Space.
 * A link row leaves Enter to the native anchor, and Space clicks the anchor.
 */
export function MenuItem(props: MenuItemProps) {
	const { close, static: isStatic } = useMenuActions()

	const submenu = useMenuSubLevel()

	const { disabled, className, children, onAction, closeOnAction = true, checked } = props

	// The row needs no id of its own: it takes real focus, and no
	// `aria-activedescendant` points at it.
	const id = props.id

	function handleSelect() {
		if (disabled) return

		onAction?.()

		if (!closeOnAction) return

		// A static menu never closes, so a pick closes only the submenus around
		// the row.
		if (isStatic) submenu?.leave()
		else close()
	}

	// The pointer moves the same cursor the arrows do, so the menu carries one
	// highlight rather than a hover wash beside a stale focus ring, and a rove
	// picks up from the row the pointer left off on.
	const handlePointerMove = useMenuRowPointer(disabled)

	const classes = cn(row.base, className)

	// The button arm types the handlers of both elements. The handlers read
	// only what each element has.
	const {
		id: _id,
		disabled: _disabled,
		className: _className,
		children: _children,
		onAction: _onAction,
		closeOnAction: _closeOnAction,
		checked: _checked,
		onClick: consumerOnClick,
		onKeyDown: consumerOnKeyDown,
		onPointerMove: consumerOnPointerMove,
		...rest
	} = props as MenuItemBaseProps & Omit<ComponentProps<'button'>, keyof MenuItemBaseProps>

	const link = props.href !== undefined

	// Anchors with `href` are navigable via middle-click, Cmd-click, and "Open in
	// new tab", none of which fire `onClick`. A disabled link renders as a
	// `<span>` with no `href`. The other caller attributes stay on it.
	if (link && disabled) {
		return (
			<span
				{...inertLinkProps(rest as ComponentProps<'a'>)}
				id={id}
				role="menuitem"
				tabIndex={-1}
				aria-disabled={true}
				data-slot="menu-item"
				data-disabled=""
				className={classes}
			>
				{children}
			</span>
		)
	}

	return (
		<Polymorphic
			as="button"
			id={id}
			{...rest}
			// After the spread, like the composed handlers below: a consumer prop
			// must not drop the row out of roving (role) or the tab model
			// (tabIndex), turn a button into a form-submit (type), or hide the
			// disabled state. The type of an anchor names a MIME type, so a link
			// keeps the type of the caller.
			{...(!link && { type: 'button' as const })}
			role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
			aria-checked={checked}
			tabIndex={-1}
			aria-disabled={ariaAttr(disabled)}
			data-disabled={dataAttr(disabled)}
			data-slot="menu-item"
			className={classes}
			// Composed after the spread: runs consumer handlers, then selection
			// (onAction/close). The disabled guard precedes both so disabled
			// items are inert on every input path.
			onClick={(event: MouseEvent<HTMLButtonElement>) =>
				handleMenuItemClick(event, consumerOnClick, handleSelect, disabled)
			}
			// An anchor answers Enter natively but not Space. Space clicks the row,
			// so it navigates and selects. Enter stays native.
			onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) =>
				link
					? handleMenuLinkKeyDown(event, consumerOnKeyDown)
					: handleMenuItemKeyDown(event, consumerOnKeyDown, handleSelect, disabled)
			}
			onPointerMove={composeEventHandlers(consumerOnPointerMove, handlePointerMove)}
		>
			{children}
			{checked && <Glyph icon={Check} data-slot="menu-item-check" className={cn(row.check)} />}
		</Polymorphic>
	)
}
