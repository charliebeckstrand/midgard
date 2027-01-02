import { act } from '@testing-library/react'
import { vi } from 'vitest'

/** jsdom has no scroll. Each group can cross the edge of the screen on demand. */
const visits = new Map<Element, (near: boolean) => void>()

/**
 * Gives jsdom the observer that the list of records needs, and the way to move the group of a
 * row to the screen and away from it.
 */
export function watchRows() {
	vi.stubGlobal(
		'IntersectionObserver',
		class {
			private readonly report: (entries: Partial<IntersectionObserverEntry>[]) => void

			constructor(report: (entries: Partial<IntersectionObserverEntry>[]) => void) {
				this.report = report
			}

			observe(target: Element) {
				visits.set(target, (isIntersecting) => this.report([{ target, isIntersecting }]))
			}

			unobserve(target: Element) {
				visits.delete(target)
			}
		},
	)

	return (row: HTMLElement, near: boolean) => {
		for (const [group, visit] of visits) {
			if (group.contains(row)) act(() => visit(near))
		}
	}
}
