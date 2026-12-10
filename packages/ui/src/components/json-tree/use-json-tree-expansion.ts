'use client'

import type { RefObject } from 'react'
import { useCallback, useState } from 'react'
import { useControllable } from '../../hooks/use-controllable'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useStableEvent } from '../../hooks/use-stable-event'
import { toggleItem } from '../../utilities/toggle-item'

/**
 * The union of `expanded` and `paths`.
 *
 * @internal
 * @returns A new set, or `undefined` when `expanded` already holds each path.
 */
export function unionExpandedSet(
	expanded: ReadonlySet<string>,
	paths: ReadonlySet<string>,
): Set<string> | undefined {
	let next: Set<string> | undefined

	for (const path of paths) {
		if (expanded.has(path)) continue

		next ??= new Set(expanded)

		next.add(path)
	}

	return next
}

/** The empty set of paths: no branch is open. @internal */
export const NO_PATHS: ReadonlySet<string> = new Set()

type JsonTreeExpansion = {
	/** The controlled set of open paths. `undefined` leaves the tree uncontrolled. */
	expanded: Set<string> | undefined
	/** Called when the controlled set changes. The uncontrolled arm does not call it. */
	onExpandedChange: ((expanded: Set<string>) => void) | undefined
	/** Nested levels open by default in the uncontrolled arm. */
	defaultExpandDepth: number
	/** Paths that open by default in the uncontrolled arm, such as the search matches. */
	autoOpen?: ReadonlySet<string>
	/**
	 * The uncontrolled toggles that the recursive variant also reads and writes
	 * (`JsonTreeContext.userOpen`). The tree swaps its variant when `data` grows
	 * past the window threshold or for a print, and the toggles outlive the swap.
	 */
	memory: RefObject<Map<string, boolean>>
}

/**
 * Open state for the virtualized {@link JsonTree}.
 *
 * @remarks
 * A controlled tree resolves each branch from the `expanded` set alone. An
 * uncontrolled tree keeps only the user's toggles. It resolves each other
 * branch per render: an `autoOpen` path opens, then a branch above
 * `defaultExpandDepth` opens. The recursive variant uses the same order. Thus
 * a `data` value that arrives after the mount opens to the depth default.
 *
 * @internal
 */
export function useJsonTreeExpansion({
	expanded,
	onExpandedChange,
	defaultExpandDepth,
	autoOpen = NO_PATHS,
	memory,
}: JsonTreeExpansion): {
	isOpen: (path: string, depth: number) => boolean
	toggle: (path: string, open: boolean) => void
} {
	// The latch of `useControllable`, so the open state follows the set after a
	// later `undefined` (§7.3).
	const controlled = useControlledLatch(expanded)

	const [resolved = NO_PATHS, setExpanded] = useControllable<Set<string>>({
		value: expanded,
		onValueChange: (next) => onExpandedChange?.(next ?? new Set()),
	})

	const [userOpen, setUserOpen] = useState<ReadonlyMap<string, boolean>>(
		() => new Map(memory.current),
	)

	const isOpen = useCallback(
		(path: string, depth: number) => {
			if (controlled) return resolved.has(path)

			return userOpen.get(path) ?? (autoOpen.has(path) || depth < defaultExpandDepth)
		},
		[controlled, resolved, userOpen, autoOpen, defaultExpandDepth],
	)

	// The memory outlives the variant. The state drives this render.
	const remember = useStableEvent((path: string, open: boolean) => {
		memory.current.set(path, open)
	})

	/** Flips the branch at `path`. `open` is its current resolved state. */
	const toggle = useCallback(
		(path: string, open: boolean) => {
			if (controlled) {
				setExpanded((prev) => toggleItem(prev ?? new Set<string>(), path))

				return
			}

			remember(path, !open)

			setUserOpen((prev) => new Map(prev).set(path, !open))
		},
		[controlled, setExpanded, remember],
	)

	return { isOpen, toggle }
}
