import { useMemo, useState } from 'react'
import { createCascadeSelection } from 'ui/column-picker'
import type { Place } from './depots.ts'
import { getChildren, getKey } from './depots.ts'

/** The selection of a demo picker, where a selected region or city covers its descendants. */
export function useSelection(roots: readonly Place[]) {
	const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set(['west']))

	const selection = useMemo(
		() => createCascadeSelection(roots, selected, { getKey, getChildren }),
		[roots, selected],
	)

	return {
		selected,
		setSelected,
		getState: selection.getState,
		onToggle: (node: Place, checked: boolean) => setSelected(selection.toggle(node, checked)),
		onToggleMany: (nodes: readonly Place[], checked: boolean) =>
			setSelected(selection.toggleMany(nodes, checked)),
	}
}
