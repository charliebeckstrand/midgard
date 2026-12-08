'use client'

import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { isValidElement, useId } from 'react'
import { useControllable, useControllableFlag } from '../../hooks/use-controllable'
import { k } from '../../recipes/kata/tree'
import { flattenFragments } from '../../utilities/children'
import { useTreeContext } from './context'
import { TreeItemChildren } from './tree-item-children'
import { TreeItemContent } from './tree-item-content'

/**
 * Props for {@link TreeItem}. The root `<div>`, which holds the row and its
 * group, takes the rest. The item gives `prefix` and `defaultChecked` a
 * meaning of its own.
 */
export type TreeItemProps = Omit<ComponentProps<'div'>, 'prefix' | 'defaultChecked'> & {
	/** The item label. */
	label: ReactNode
	/** Icon before the label. */
	icon?: ReactElement
	/** Initial open state when uncontrolled. Ignored when `open` is provided. @defaultValue false */
	defaultOpen?: boolean
	/**
	 * Controlled open state. Pair it with `onOpenChange`.
	 *
	 * @defaultValue Uncontrolled, with `defaultOpen` as the first state.
	 */
	open?: boolean
	/** Fires when the user toggles the item, in both controlled and uncontrolled modes. */
	onOpenChange?: (open: boolean) => void
	/**
	 * Fires when the row is activated, by a click or by Enter. Space also
	 * activates a row that is not checkable.
	 *
	 * A branch row toggles, which `onOpenChange` already reports. A checkable
	 * leaf row toggles its check, which `onCheckedChange` reports. Another leaf
	 * row does nothing a caller can see, so this is how a caller selects a leaf.
	 * It fires for each kind of row, because the fact reported is the activation
	 * rather than what follows it. A click on the check box and Space on a
	 * checkable row toggle the check only, so neither fires. ArrowRight and
	 * ArrowLeft open, close, or move focus, so neither fires. A leaf row with
	 * `onAction` takes the hover wash and shows the pointer, and a leaf row with
	 * no `onAction` and no check state does neither. A click handler on the root
	 * does not count, because the root also holds the group of the item.
	 */
	onAction?: () => void
	/**
	 * Marks the row as the current item, such as the page that a navigation tree
	 * shows. The row gets `aria-current="true"` and a `Mark`, which travels to
	 * the next current row of the tree. The chevron column hangs before the box
	 * of the row, so the fill starts at the content after it, such as the icon
	 * or the label. On a leaf, a `prefix` takes the chevron column, so the fill
	 * starts at the prefix. A tree with no branch and no prefix of a leaf has
	 * no chevron column, so the fill starts at the edge of the tree.
	 *
	 * @remarks
	 * `current` is not a selection. The tree has no selection model, so the row
	 * gets no `aria-selected`. With `aria-selected` on one row, AT reads
	 * "not selected" on each other row.
	 * @defaultValue false
	 */
	current?: boolean
	/**
	 * Controlled check state. A value makes the row a checkable item: the row
	 * gets `aria-checked` and draws a check box before the icon.
	 *
	 * @remarks
	 * The row is the checkbox, as in the ARIA checkbox tree. Do not put a
	 * Checkbox in `prefix`. Use `'mixed'` for a branch with only some children
	 * checked. The tree does not compute it, because the caller holds the state
	 * of each item.
	 *
	 * @defaultValue Uncontrolled, with `defaultChecked` as the first state.
	 */
	checked?: boolean | 'mixed'
	/**
	 * Initial check state when uncontrolled. A value makes the row a checkable
	 * item. Ignored when `checked` is provided.
	 *
	 * @defaultValue No check state: the row is not a checkable item.
	 */
	defaultChecked?: boolean | 'mixed'
	/**
	 * Fires when the user toggles the check, by Space, by a click on the box, or
	 * by an activation of a leaf row. A `'mixed'` row toggles to `true`. Fires in
	 * both controlled and uncontrolled modes.
	 */
	onCheckedChange?: (checked: boolean) => void
	/**
	 * Slot before the icon, for content such as a status dot. A leaf has no
	 * chevron, so on a leaf the prefix takes the chevron column, and a prefix
	 * no wider than the column does not move the icon. On a branch, the prefix
	 * follows the chevron and moves the icon. It must hold no interactive
	 * control: a treeitem is one control, so a nested control is a second Tab
	 * stop that AT reads as part of the row. A click here activates the row. Its
	 * text is not in the name of the row.
	 */
	prefix?: ReactNode
	/**
	 * Slot after the label, for content such as a count or a badge. It must hold
	 * no interactive control, as `prefix`. A click here activates the row. Its
	 * text follows the label in the name of the row, so give a status icon a
	 * text alternative.
	 */
	suffix?: ReactNode
	/**
	 * Disables the row. The row gets `aria-disabled` and `data-disabled`. A
	 * click does not activate it, so it does not toggle, does not check, and
	 * does not fire `onAction`. The row is not focusable: the arrows, type-ahead,
	 * and the Tab stop skip it, as they skip a disabled tab.
	 *
	 * @remarks
	 * A disabled branch disables each item of its group too, because ARIA
	 * applies `aria-disabled` to the owned group. The branch keeps its open
	 * state: `defaultOpen` and `open` still show the group.
	 * @defaultValue false
	 */
	disabled?: boolean
	/** Nested tree items. */
	children?: ReactNode
	/**
	 * The class of the `role="treeitem"` row, not of the root. The content of
	 * the row is in one `tree-item-body` slot, so a class for the layout of
	 * the content goes on that slot (`[&>[data-slot=tree-item-body]]:…`).
	 */
	className?: string
}

/**
 * A `role="treeitem"` row within a `<Tree>`. It renders a chevron when it has
 * children, an optional check box, the optional `icon` and `label`, and
 * `prefix`/`suffix` slots. Tracks expanded state controllably
 * (`open`/`onOpenChange`) or uncontrolled (`defaultOpen`), nests its
 * `children` as a collapsible group, and inherits depth and indent from tree
 * context. Its row takes the step of the nearest density scope. On a coarse
 * pointer, the row is at least 44 px tall (`touch-pitch-row`). Only the row
 * of a closed branch has the muted ink. A leaf and an open branch have the
 * strong ink. Only a row that acts on a click shows the pointer: a branch, a
 * checkable row, or a row with `onAction`. On hover, that row takes the hover
 * wash and the strong ink. While the label
 * truncates, a hover of the row and a keyboard focus of the row show the full
 * label in a tooltip (WCAG 1.4.10).
 *
 * @remarks
 * Client component. Reflects expansion as `aria-expanded` and nesting as
 * `aria-level`/`aria-posinset`/`aria-setsize`. The child group is a sibling of
 * the row in the DOM, so the open row owns it through `aria-owns`. The row takes
 * its name from its `label` and its `suffix` through `aria-labelledby`. The
 * text of the `prefix` and of the owned group does not join the name. With `checked` or
 * `defaultChecked`, the row is a checkable item and reflects the state as
 * `aria-checked`. The row and its group stamp `data-open` while the branch is
 * open. A `disabled` row is `aria-disabled`, stamps `data-disabled`, and takes
 * no focus. Keyboard: Enter toggles a branch (or the check of a checkable
 * leaf), Space toggles the check of a checkable row and acts as Enter on
 * another row, ArrowRight expands a collapsed branch, ArrowLeft collapses an
 * open one. Focus moves between items on {@link Tree}: ArrowRight on an open
 * branch to its first child, ArrowLeft on a closed branch or a leaf to its parent.
 *
 * @see {@link Tree}
 */
export function TreeItem({
	label,
	icon,
	defaultOpen = false,
	open: controlledOpen,
	onOpenChange,
	onAction,
	current,
	checked: controlledChecked,
	defaultChecked,
	onCheckedChange,
	disabled: ownDisabled = false,
	prefix,
	suffix,
	children,
	className,
	...props
}: TreeItemProps) {
	// A disabled branch disables its group, so an item is disabled when its own
	// prop or an ancestor says so.
	const { disabled: groupDisabled } = useTreeContext()

	const disabled = ownDisabled || groupDisabled

	const [open, setOpen] = useControllableFlag({
		value: controlledOpen,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const [checked, setChecked] = useControllable<boolean | 'mixed'>({
		value: controlledChecked,
		defaultValue: defaultChecked,
		onValueChange: (next) => onCheckedChange?.(next === true),
	})

	// A `'mixed'` row toggles to `true`, as a tri-state checkbox does.
	const toggleChecked = () => setChecked((prev) => prev !== true)

	// The row is a branch only when its children hold an element. The check
	// recurses into each Fragment, as `stampTreePositions` does. Thus a falsy or
	// empty `children`, or an empty Fragment, reads as a leaf: no chevron, and
	// `aria-expanded` stays off. A bare `!= null` check, or `Children.toArray`,
	// would announce `children={[]}` or `<></>` as a collapsed parent.
	const hasChildren = flattenFragments(children).some(({ node }) => isValidElement(node))

	// The row owns the group by this id, which keeps two trees apart.
	const groupId = useId()

	return (
		// The kata of the tree selects `tree-item`, so the anchor comes after the spread.
		<div {...props} data-slot="tree-item" className={k().item.base}>
			<TreeItemContent
				label={label}
				icon={icon}
				prefix={prefix}
				suffix={suffix}
				current={current}
				checked={checked}
				disabled={disabled}
				onToggleChecked={toggleChecked}
				hasChildren={hasChildren}
				onAction={onAction}
				open={open}
				onOpenChange={setOpen}
				groupId={groupId}
				className={className}
			/>
			{hasChildren && (
				<TreeItemChildren id={groupId} open={open} disabled={disabled} label={label}>
					{children}
				</TreeItemChildren>
			)}
		</div>
	)
}
