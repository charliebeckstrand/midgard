'use client'

import { Check, ChevronRight, Minus } from 'lucide-react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { useId, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useTruncation } from '../../hooks/use-truncation'
import { Glyph } from '../../primitives/glyph/glyph'
import { Mark } from '../../primitives/mark'
import { useMarkLabel } from '../../primitives/mark/context'
import { k } from '../../recipes/kata/tree'
import { hasContent } from '../../utilities/children'
import { isActivationKey, isHeldActivation } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { Icon } from '../icon'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import { useTreeContext, useTreePosition } from './context'
import { CHECK_SELECTOR } from './tree-constants'
import type { TreeItemProps } from './tree-item'
import { branchToggleKey } from './tree-keyboard'

/**
 * Props for {@link TreeItemContent}.
 *
 * @internal
 */
type TreeItemContentProps = Pick<
	TreeItemProps,
	'label' | 'icon' | 'prefix' | 'suffix' | 'current' | 'onAction' | 'className'
> & {
	/** The check state. `undefined` makes a row with no check box. */
	checked?: boolean | 'mixed'
	/** Whether the row is disabled, by its own prop or by a disabled ancestor. */
	disabled: boolean
	/** Runs when the user toggles the check box. */
	onToggleChecked: () => void
	hasChildren: boolean
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The id of the child group, which the open row owns. */
	groupId: string
}

/**
 * The `role="treeitem"` row rendered by {@link TreeItem}: chevron,
 * optional check box, optional `icon`, `label`, and `prefix`/`suffix` slots.
 * On a leaf, the `prefix` takes the empty chevron column. The chevron column
 * hangs before the box of the row, so the hover wash, the ring, and the `Mark`
 * start at the content after it: the check box, the prefix of a branch, the
 * icon, or the label. A leaf with a prefix has no chevron column, so its box
 * starts at the prefix. A tree with no branch and no prefix of a leaf hides
 * the column of each row, so the box of each row starts at the edge of the tree.
 * Toggles expansion on a branch row and the check on a checkable leaf row. On a
 * checkable row, `Space` and a click on the box toggle the check. `ArrowRight`
 * opens a closed branch and `ArrowLeft` closes an open one. Reads depth and
 * ARIA position from tree context. A disabled row takes no focus, and a click
 * or a key on it toggles nothing. Only the row of a closed branch has the
 * muted ink. Only a row that acts on a click (a branch, a checkable row, or a
 * row with `onAction`) shows the pointer. On hover, that row takes the hover
 * wash and the strong ink.
 * While the label truncates, a hover of the row and a
 * keyboard focus of the row show the full label in a tooltip (WCAG 1.4.10). The label names the row, so the tooltip adds no description.
 *
 * @internal
 */
export function TreeItemContent({
	label,
	icon,
	prefix,
	suffix,
	current,
	checked,
	disabled,
	onToggleChecked,
	hasChildren,
	onAction,
	open,
	onOpenChange,
	groupId,
	className,
}: TreeItemContentProps) {
	const { depth, animate } = useTreeContext()

	const labelId = useId()

	const suffixId = useId()

	const hasSuffix = hasContent(suffix)

	const hasPrefix = hasContent(prefix)

	const { posinset, setsize } = useTreePosition()

	const checkable = checked !== undefined

	// The row was activated. A branch toggles its expansion, and a checkable leaf
	// toggles its check, so the label is the hit area of the box.
	const activate = () => {
		onAction?.()

		if (hasChildren) onOpenChange(!open)
		else if (checkable) onToggleChecked()
	}

	const handleClick = (event: MouseEvent<HTMLDivElement>) => {
		if (disabled) return

		// A click on the box toggles the check only. It is not a row activation.
		if (event.target instanceof Element && event.target.closest(CHECK_SELECTOR)) {
			onToggleChecked()

			return
		}

		activate()
	}

	const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		// A row can hold the focus when it turns disabled, so a key does nothing
		// on it. The tree still moves the focus off it.
		if (event.target !== event.currentTarget || disabled) return

		// A chord is for the browser, such as a step back in the history.
		if (hasBrowserModifier(event)) return

		// A held key toggles or activates the row one time.
		if (isHeldActivation(event)) {
			event.preventDefault()

			return
		}

		// On a checkable row, Space toggles the check, as on a checkbox.
		if (event.key === ' ' && checkable) {
			event.preventDefault()

			onToggleChecked()

			return
		}

		if (isActivationKey(event.key)) {
			event.preventDefault()

			activate()

			return
		}
		// A branch opens on the arrow toward its children and closes on the arrow
		// back. The tree moves focus on the other two cases.
		if (hasChildren && branchToggleKey(event, open)) {
			event.preventDefault()

			onOpenChange(!open)
		}
	}

	// A row acts on a click when it toggles, checks, or reports the activation.
	// Another row does nothing on a click, so it does not take the hover wash and does
	// not show the pointer.
	const interactive = hasChildren || checkable || onAction !== undefined

	// A leaf with a prefix puts the prefix in its chevron column, so it has no column to hang.
	const hung = hasChildren || !hasPrefix

	const slots = k({ closed: hasChildren && !open, current, hung, interactive })

	// The mark paints a wash, so the content of the row takes its ink on the mark
	// from `data-marked`, and splits while the mark travels across it.
	const markLabel = useMarkLabel(current)

	// The row triggers the reveal, so its contact, not the contact of the label, arms the measure.
	const rowRef = useRef<HTMLDivElement>(null)

	const [labelRef, truncated] = useTruncation<HTMLSpanElement>({ armRef: rowRef })

	const row = (
		<div
			role="treeitem"
			aria-expanded={hasChildren ? open : undefined}
			// The group is a sibling of the row, so the row owns it. The group is in the
			// DOM while the row is open, so the reference never dangles.
			aria-owns={hasChildren && open ? groupId : undefined}
			// The label and the suffix name the row, so the name holds each word that
			// shows after the label (WCAG 2.5.3). The prefix stays out, so the name
			// starts with the label and the typeahead matches it. The owned group
			// stays out.
			aria-labelledby={hasSuffix ? `${labelId} ${suffixId}` : labelId}
			aria-current={ariaAttr(current)}
			aria-checked={checked}
			aria-disabled={ariaAttr(disabled)}
			aria-level={depth + 1}
			aria-posinset={posinset}
			aria-setsize={setsize}
			// A disabled row has no tabindex, so it takes no focus, as a disabled button
			// does. Roving watches the attribute, so the Tab stop leaves the row when
			// it turns disabled.
			tabIndex={disabled ? undefined : -1}
			data-slot="tree-item-content"
			data-open={dataAttr(open)}
			data-disabled={dataAttr(disabled)}
			className={cn(slots.item.content, className)}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
		>
			{current && <Mark className={slots.item.mark} />}
			<span {...markLabel} data-slot="tree-item-body" className={slots.item.body}>
				{/* The column turns, not the icon: the transition of the recipe is on the column. */}
				{hung ? (
					// The column hangs before the box of the row, so the fill starts at the content after it.
					<span className={slots.hang}>
						<span
							data-open={dataAttr(open)}
							data-still={dataAttr(!animate)}
							className={slots.chevron}
							aria-hidden="true"
						>
							{hasChildren && <Icon icon={ChevronRight} />}
						</span>
					</span>
				) : (
					// A leaf has no chevron, so its prefix takes the chevron column. The icon
					// then stays in line with the icons of the other rows of its level.
					<span data-slot="tree-item-prefix" className={slots.affix.lead}>
						{prefix}
					</span>
				)}
				{checkable && <TreeItemCheck checked={checked} slots={slots.check} />}
				{hasChildren && hasPrefix && (
					<span data-slot="tree-item-prefix" className={slots.affix.base}>
						{prefix}
					</span>
				)}
				{icon && <Icon icon={icon} />}
				<span ref={labelRef} id={labelId} data-slot="tree-item-label" className={slots.label}>
					{label}
				</span>
				{hasSuffix && (
					<span id={suffixId} data-slot="tree-item-suffix" className={slots.affix.base}>
						{suffix}
					</span>
				)}
			</span>
		</div>
	)

	return (
		<Tooltip echo disabled={!truncated}>
			<TooltipTrigger ref={rowRef}>{row}</TooltipTrigger>

			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	)
}

/**
 * The check box of a checkable row of {@link TreeItemContent}. It is a picture
 * of the state, so it is hidden from assistive technology: the row carries
 * `aria-checked`.
 *
 * @internal
 */
function TreeItemCheck({
	checked,
	slots,
}: {
	checked: boolean | 'mixed'
	slots: ReturnType<typeof k>['check']
}) {
	const glyph = checked === 'mixed' ? Minus : Check

	return (
		<span
			data-slot="tree-item-check"
			data-checked={dataAttr(checked !== false)}
			aria-hidden="true"
			className={slots.base}
		>
			{checked !== false && <Glyph icon={glyph} className={slots.mark} strokeWidth={2} />}
		</span>
	)
}
