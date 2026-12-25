import { vi } from 'vitest'

/**
 * Gives each element a box, and reports it to each `ResizeObserver` as a
 * browser does. jsdom has no layout, and a map draws the texts of its regions
 * only in a measured box. `afterEach(restoreBox)` takes the box away.
 */
export function stubBox(width: number, height: number) {
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
		new DOMRect(0, 0, width, height),
	)

	vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(width)

	vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(height)

	vi.stubGlobal(
		'ResizeObserver',
		class {
			readonly report: () => void

			constructor(callback: ResizeObserverCallback) {
				this.report = () => callback([], this as unknown as ResizeObserver)
			}

			observe() {
				queueMicrotask(this.report)
			}

			unobserve() {}

			disconnect() {}
		},
	)
}

/** Takes the box of {@link stubBox} away. */
export function restoreBox() {
	vi.restoreAllMocks()

	vi.unstubAllGlobals()
}
