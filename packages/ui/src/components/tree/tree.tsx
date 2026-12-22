'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, KeyboardEvent, ReactNode } from 'react'
import { useCallback, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { MarkScope } from '../../primitives/mark'
import type { Mount } from '../../primitives/mount'
import type { scale } from '../../recipes/kata/tree'
import { k } from '../../recipes/kata/tree'
import { Box } from '../../structure/box'
import type { AccessibleName } from '../../types/accessible-name'
import { TreeContext } from './context'
import { ITEM_SELECTOR, ROVING_ITEM_SELECTOR } from './tree-constants'
import { stampTreePositions } from './tree-item-children'
import { treeMoveForKey, treeMoveTarget } from './tree-keyboard'

/** Props for {@link Tree}. Requires `aria-label` or `aria-labelledby`. */
export type TreeProps = AccessibleName &
	Omit<ComponentProps<'div'>, 'aria-label' | 'aria-labelledby'> & {
		/**
		 * The density step of the icons, the text, and the indent of all items.
		 * Omit it to take the step of the nearest density scope. A step makes the
		 * tree a density scope.
		 */
		size?: ScaleStep<typeof scale>
		/**
		 * Indents each nested group by the chevron width plus the row gap.
		 * @defaultValue true
		 */
		indent?: boolean
		/**
		 * What happens to a branch's children while it is closed.
		 *
		 * Under the default `active` a closed branch unmounts its children, so every
		 * expansion inside it is lost. Reopening shows them collapsed again, because
		 * an uncontrolled {@link TreeItem} keeps its own open state. `lazy` holds a
		 * branch from its first open, preserving that state and any scroll position
		 * or focus within it. `always` holds every branch from mount, which renders
		 * the whole tree up front: appropriate only for a bounded one.
		 *
		 * @defaultValue 'active'
		 */
		mount?: Mount
		/**
		 * Whether the tree moves: the mark of the current row travels to the
		 * next current row, and a branch opens and closes with a height
		 * transition and a turn of its chevron. Set `false` to paint each change
		 * at once. Under reduced motion, no part of the tree moves: the mark
		 * fades to the next row, and a branch opens and closes at once.
		 *
		 * @defaultValue true
		 */
		animate?: boolean
		children: ReactNode
	}

/**
 * A tree view with keyboard navigation. It is a `role="tree"` with a roving
 * tabindex and the APG arrow moves to a first child and to a parent. Type-ahead
 * moves to the next visible, enabled row whose label starts with the typed
 * text. While the reader types a name with a space in it, Space goes on with
 * the name and does not activate the row. The arrows, type-ahead, and the Tab
 * stop skip a disabled row. It keeps the first item tabbable across open/close and filtering, and shares
 * depth and `indent` to nested items via context. Requires
 * `aria-label`/`aria-labelledby`. A consumer `ref` reaches the tree element. A
 * consumer `onKeyDown` runs before the arrow moves and the roving, so a
 * consumer can add a key, such as Delete. It does not get a Space that goes on
 * with a typed name.
 */
export function Tree({
	size,
	indent = true,
	mount = 'active',
	animate = true,
	children,
	className,
	ref: consumerRef,
	onKeyDown,
	...labelProps
}: TreeProps) {
	const ref = useRef<HTMLDivElement>(null)

	// Roving reads `ref`, so a consumer `ref` joins it.
	const setRoot = useComposedRefs(ref, consumerRef)

	const rovingKeyDown = useA11yRoving(ref, {
		itemSelector: ROVING_ITEM_SELECTOR,
		orientation: 'vertical',
		focusOnEmpty: true,
		// Roving owns the one tab stop. It seats the stop on the first treeitem, keeps
		// it there as the rendered set changes, and moves it to the item that takes
		// focus.
		manageTabIndex: true,
		// A printable key moves to the next visible row whose label starts with the
		// typed text. The name of the row starts with its label and leaves the prefix
		// out, so the affix text does not match.
		typeahead: true,
	})

	// The horizontal arrows of the tree model: to the first child of an open
	// branch, or to the parent of a closed branch or a leaf. A branch row opens
	// and closes itself first and cancels the event. Every other key goes to roving.
	// The consumer's handler runs first, and roving takes no gate on it.
	const handleKeyDown = useCallback(
		(event: KeyboardEvent<HTMLDivElement>) => {
			onKeyDown?.(event)

			const container = ref.current

			const item = event.target

			const onItem =
				!event.defaultPrevented && item instanceof HTMLElement && item.matches(ITEM_SELECTOR)

			const move = onItem && treeMoveForKey(event, item.getAttribute('aria-expanded') === 'true')

			if (container && onItem && move) {
				event.preventDefault()

				focusFromInput(treeMoveTarget(container, item, move, ROVING_ITEM_SELECTOR))

				return
			}

			rovingKeyDown(event)
		},
		[onKeyDown, rovingKeyDown],
	)

	const rootContextValue = useMemo(
		() => ({ depth: 0, disabled: false, indent, mount, animate }),
		[indent, mount, animate],
	)

	return (
		<TreeContext value={rootContextValue}>
			<Box
				{...labelProps}
				ref={setRoot}
				role="tree"
				data-slot="tree"
				density={size}
				className={cn(k().base, className)}
				onKeyDown={handleKeyDown}
			>
				{/* The mark of the current row travels to the next current row of the tree. An
				    indented row starts further in, so the mark travels on both axes. */}
				<MarkScope animate={animate}>{stampTreePositions(children)}</MarkScope>
			</Box>
		</TreeContext>
	)
}
