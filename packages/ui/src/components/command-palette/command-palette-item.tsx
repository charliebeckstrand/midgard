'use client'

import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { use, useId, useState } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useKeyedValue } from '../../hooks/use-keyed-value'
import { inertLinkProps } from '../../primitives/link/link-inert'
import { usePanelState } from '../../primitives/panel/context'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { Polymorphic } from '../../primitives/polymorphic'
import { OptionRowContext } from '../../primitives/virtual/context'
import { k } from '../../recipes/kata/command-palette'
import { hasContent } from '../../utilities/children'
import { TooltipAnchor } from '../tooltip/tooltip-anchor'
import { CommandPalettePreviewContext } from './context'

type CommandPaletteItemBaseProps = {
	/**
	 * Disables the item, so that it cannot be selected.
	 * @defaultValue false
	 */
	disabled?: boolean
	className?: string
	children?: ReactNode
	/**
	 * Fires when the reader selects the item: a click, or Enter while the item has
	 * the highlight. It runs after the `onClick` of the item, and then the palette
	 * closes unless `closeOnAction` is false. A disabled item does not run it.
	 */
	onAction?: () => void
	/** Closes the palette after the action. @defaultValue true */
	closeOnAction?: boolean
	/**
	 * Content that shows in a popover beside the item, such as the result of a
	 * race. It opens when the pointer rests on the item, or when an arrow key moves
	 * to it. It does not open while the reader types, or on a touch screen. The
	 * popover takes no press and no focus, and a screen reader does not read it, so
	 * give no information there that the item does not lead to.
	 */
	preview?: ReactNode
}

// Href discrimination comes from the shared PolymorphicProps. Rendered custom:
// carries `role="option"`, `tabIndex` -1, and palette-close on activation.
/** Props for {@link CommandPaletteItem}; polymorphic over `<button>` and, when `href` is set, the configured Link. */
export type CommandPaletteItemProps = CommandPaletteItemBaseProps &
	PolymorphicProps<'button', keyof CommandPaletteItemBaseProps>

/**
 * Selectable palette entry (`role="option"`): renders a `<button>` or, when
 * `href` is set, a Link anchor. The row takes no Tab stop (`tabIndex` -1):
 * the focus stays on the input, and its active-descendant points at the row.
 * Runs the consumer `onClick` then `onAction`, closing the palette afterward
 * unless `closeOnAction` is false;
 * `disabled` items are inert on every input path. A disabled link renders an
 * inert `<span>` with no `href`. A press on any row keeps focus on the input:
 * the row cancels the mousedown default after a consumer `onMouseDown` runs.
 * In a {@link CommandPaletteItems} list, the row gives the item its id and its
 * `aria-setsize` and `aria-posinset`.
 */
export function CommandPaletteItem(props: CommandPaletteItemProps) {
	const { setOpen } = usePanelState()

	const close = () => setOpen(false)

	const autoId = useId()

	// A row of `CommandPaletteItems` names the item, because the host points
	// `aria-activedescendant` at the row before it mounts.
	const row = use(OptionRowContext)

	// Stable id; the input's aria-activedescendant points at the active item.
	// Outside a row, an explicit `id` wins.
	const id = row?.id ?? props.id ?? autoId

	const { disabled, className, children, onAction, closeOnAction = true, preview } = props

	const hasPreview = hasContent(preview)

	const onClick = (props as { onClick?: (event: MouseEvent<HTMLElement>) => void }).onClick

	const onMouseDown = (props as { onMouseDown?: (event: MouseEvent<HTMLElement>) => void })
		.onMouseDown

	// The input holds the query and the arrow keys that move the active
	// descendant, so focus must stay there. A press focuses a `tabIndex={-1}`
	// row unless the row cancels the mousedown default. The consumer handler
	// runs first, and the hold also applies to a disabled row.
	const holdFocus = composeEventHandlers(onMouseDown, (event: MouseEvent<HTMLElement>) =>
		event.preventDefault(),
	)

	function handleSelect(event: MouseEvent<HTMLElement>) {
		// The disabled guard runs before the consumer handler, so disabled
		// items are inert on every input path. A disabled link renders no
		// anchor, so this guard only reaches the button.
		if (disabled) {
			event.preventDefault()

			return
		}

		// The consumer handler runs first, then selection/close.
		onClick?.(event)

		onAction?.()

		if (closeOnAction) close()
	}

	// Attributes shared by the inert span and the element. They spread after
	// `forwardedProps`, so the option wiring wins on collision.
	const optionProps = {
		id,
		...(row && { 'aria-setsize': row.setSize, 'aria-posinset': row.posInSet }),
		role: 'option' as const,
		tabIndex: -1,
		'data-slot': 'command-palette-item',
		'data-disabled': dataAttr(disabled),
		'aria-disabled': ariaAttr(disabled),
		className: cn(k.item().base, className),
		onClick: handleSelect,
		onMouseDown: holdFocus,
	}

	// Middle-click and "Open in new tab" fire no `click`, so a click guard cannot
	// stop them. A disabled link renders a `<span>` with no `href`, as `MenuItem`
	// does.
	if (props.href !== undefined && disabled) {
		return <span {...inertLinkProps({ ...forwardedProps(props), ...optionProps })}>{children}</span>
	}

	const option = (
		<Polymorphic
			as="button"
			{...(forwardedProps(props) as ComponentProps<'button'>)}
			{...optionProps}
			// The type of an anchor names a MIME type, so a link keeps the type of
			// the caller.
			{...(props.href === undefined && { type: 'button' as const })}
		>
			{children}
		</Polymorphic>
	)

	return (
		<>
			{option}
			{hasPreview && <ItemPreview id={id}>{preview}</ItemPreview>}
		</>
	)
}

/**
 * The preview of an item, in a tooltip panel beside its row. It reads here, and
 * not in the item, whether it shows, so a move of the highlight renders no item.
 * The panel mounts on the first show, so a list of items mounts no closed panel.
 *
 * @internal
 */
function ItemPreview({ id, children }: { id: string; children: ReactNode }) {
	const open = useKeyedValue(use(CommandPalettePreviewContext) ?? null, id, false)

	const [reference, setReference] = useState<HTMLElement | null>(null)

	if (open && reference === null) setReference(document.getElementById(id))

	if (reference === null) return null

	return (
		<TooltipAnchor
			open={open}
			reference={reference}
			placement="right-start"
			// Clears the padding of the dialog panel, so the popover sits beside the panel.
			offset={32}
			sides="roomier"
			surfaceClassName={k().previewSurface}
		>
			<div inert data-slot="command-palette-preview" className={k().preview}>
				{children}
			</div>
		</TooltipAnchor>
	)
}

/**
 * Drops the item's own props, leaving the host element's attributes to forward.
 *
 * @internal
 */
function forwardedProps<
	T extends CommandPaletteItemBaseProps & { onClick?: unknown; onMouseDown?: unknown },
>({
	disabled: _disabled,
	className: _className,
	children: _children,
	onAction: _onAction,
	closeOnAction: _closeOnAction,
	preview: _preview,
	onClick: _onClick,
	onMouseDown: _onMouseDown,
	...rest
}: T) {
	return rest
}
