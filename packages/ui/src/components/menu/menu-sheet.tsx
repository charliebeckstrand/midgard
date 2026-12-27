'use client'

import type { ReactNode } from 'react'
import { useCallback, useId, useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { PopoverGlassContext } from '../../primitives/glass/context'
import { k } from '../../recipes/kata/menu'
import { accessibleName } from '../../utilities/accessible-name'
import { hasContent } from '../../utilities/children'
import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
} from '../drawer'
import { useMenuActions, useMenuState } from './context'
import { MENUITEM_SELECTOR, firstMenuRow } from './use-menu-root'

/** Props for {@link MenuSheet}. */
type MenuSheetProps = {
	/** The heading of the sheet. Omit it to use the name of the trigger. */
	title?: ReactNode
	/** A line of text below the heading. */
	description?: ReactNode
	/** The accessible name of the menu from the consumer. It does not change the heading. */
	'aria-label'?: string
	/** The id of an element that names the menu. It does not change the heading. */
	'aria-labelledby'?: string
	/** The resolved glass of the popover. The sheet takes the same surface. */
	glass: boolean
	className?: string
	children: ReactNode
}

/**
 * The accessible name of a trigger ({@link accessibleName}), if it has one.
 *
 * @internal
 */
function triggerName(trigger: HTMLElement | null): string | undefined {
	return accessibleName(trigger) || undefined
}

/**
 * The panel of a dropdown menu on a phone: a bottom sheet in place of the
 * popover. It holds the same rows, at the full width of the screen, and grows
 * to them up to the stop of the drawer, where its body scrolls. The X in its
 * header, a press on the backdrop, `Escape`, a swipe down, or a selected row closes
 * it. A sheet with no heading has no header, so it shows the Close button in a
 * footer. It has no handle, because the rows set its height. It is glass when the
 * popover is glass, or when the Surfaces setting of the reader is `'glass'`.
 *
 * @remarks
 * The sheet is a modal dialog, so focus goes into it and the rows rove by real
 * focus, as in a context menu. A press of the pointer opens the sheet with the
 * focus on the panel, not on the first row, so a tap does not show a focused
 * row. A key opens the sheet with the focus on the first row, as in the
 * popover. Focus goes back to the trigger on close.
 *
 * The heading names the sheet and the menu in it. It is the `title` of
 * {@link MenuContent}, or the name of the trigger, which is read when the sheet
 * opens. An `aria-label` or an `aria-labelledby` from {@link MenuContent} names
 * the menu in place of the heading, as in the popover. The heading and the name
 * of the sheet do not change. The `description` of {@link MenuContent} shows
 * below the heading and describes the sheet.
 *
 * @internal
 */
export function MenuSheet({
	title,
	description,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledby,
	glass,
	className,
	children,
}: MenuSheetProps) {
	const { open, menuId, size } = useMenuState()
	const { setOpen, triggerRef, openedByKey } = useMenuActions()

	const panelRef = useRef<HTMLDivElement>(null)

	// The element that takes the focus as the sheet opens: the first row after
	// a key. After a press it stays empty, so the overlay focuses its dialog,
	// which does not move. The menu panel slides in, and a focus on it at the
	// start of the slide makes iOS scroll the page. The panel can attach a
	// commit after the open, so the ref of the panel chooses it, when the panel
	// attaches and again on each open while the panel stays mounted. The drawer
	// reads it after the commit. The drawer is the one writer of the focus, and
	// the ref only gives it the target (`firstMenuRow`).
	const initialFocusRef = useRef<HTMLElement>(null)

	const setPanel = useCallback(
		(node: HTMLDivElement | null) => {
			panelRef.current = node

			if (!node || !open) return

			initialFocusRef.current = openedByKey() ? firstMenuRow(node) : null
		},
		[open, openedByKey],
	)

	const titleId = useId()

	const [triggerTitle, setTriggerTitle] = useState<string>()

	// Read on open, not in render: the trigger is a DOM node, and its name can
	// change while the menu is closed.
	useLayoutEffect(() => {
		if (open) setTriggerTitle(triggerName(triggerRef.current))
	}, [open, triggerRef])

	// The drawer holds the panel at its last open props while it exits, so the
	// effect writes `data-open` to the node, and the close drops it at once.
	useLayoutEffect(() => {
		panelRef.current?.toggleAttribute('data-open', open)
	}, [open])

	const heading = title ?? triggerTitle

	const hasHeading = hasContent(heading)

	// A name from the consumer replaces the name from the heading.
	const labelledby = ariaLabelledby ?? (ariaLabel === undefined && hasHeading ? titleId : undefined)

	const handleKeyDown = useA11yRoving(panelRef, {
		itemSelector: MENUITEM_SELECTOR,
		focusOnEmpty: true,
		paging: true,
		typeahead: true,
	})

	return (
		<PopoverGlassContext value={glass}>
			<Drawer open={open} onOpenChange={setOpen}>
				<DrawerPanel
					size={size}
					footer={!hasHeading}
					initialFocus={initialFocusRef}
					aria-label={heading === undefined || typeof heading === 'string' ? heading : undefined}
					// The dialog has the focus after a press, so the keys of the menu go on it.
					onKeyDown={handleKeyDown}
				>
					{hasHeading && (
						<DrawerHeader closable>
							<DrawerTitle id={titleId}>{heading}</DrawerTitle>

							{hasContent(description) && <DrawerDescription>{description}</DrawerDescription>}
						</DrawerHeader>
					)}

					<DrawerBody className={k.sheet.body}>
						<div
							ref={setPanel}
							id={menuId}
							role="menu"
							aria-label={ariaLabel}
							aria-labelledby={labelledby}
							tabIndex={-1}
							data-slot="menu-sheet"
							data-open={dataAttr(open)}
							className={cn(k.sheet.base, className)}
						>
							{children}
						</div>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
		</PopoverGlassContext>
	)
}
