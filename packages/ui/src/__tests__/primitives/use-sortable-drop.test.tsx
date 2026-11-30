import { renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { ControlLockContext } from '../../primitives/control/context'
import { useSortableDrop } from '../../primitives/sortable/use-sortable-drop'

/** Renders the rule with `interactive`, under a lock scope set to `locked`. */
function renderDrop(interactive: boolean, locked: boolean) {
	const wrapper = ({ children }: { children: ReactNode }) => (
		<ControlLockContext value={locked}>{children}</ControlLockContext>
	)

	return renderHook(() => useSortableDrop(interactive), { wrapper }).result.current
}

describe('useSortableDrop', () => {
	it('commits a drop while the owner is interactive and no lock applies', () => {
		expect(renderDrop(true, false)).toEqual({ commits: true, cancelDrop: undefined })
	})

	it.each([
		['the owner is not interactive', false, false],
		['a lock applies', true, true],
	])('cancels each drop while %s', (_name, interactive, locked) => {
		const { commits, cancelDrop } = renderDrop(interactive, locked)

		expect(commits).toBe(false)

		expect(cancelDrop?.()).toBe(true)
	})
})
