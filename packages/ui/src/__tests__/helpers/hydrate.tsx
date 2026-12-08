import { act } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { Root } from 'react-dom/client'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import type { Mock, MockInstance } from 'vitest'
import { expect, vi } from 'vitest'
import { attach } from './attach'
import { unmountAtCleanup } from './unmount-at-cleanup'

/** The spies and the root of a hydration, for the assertions of a case. */
type Hydration = {
	/** The `onRecoverableError` option of the root. React calls it for a mismatch that it recovers from. */
	onRecoverableError: Mock
	/** A spy on `console.error`, where React reports an attribute mismatch. */
	consoleError: MockInstance<typeof console.error>
	/** The hydrated root. A case renders a new element into it with `root.render`. */
	root: Root
}

/**
 * Hydrates `element` over the server markup in `container`, in `act`, and
 * unmounts the root in the cleanup after the case ({@link unmountAtCleanup}).
 *
 * @param container - The node that holds the server markup.
 * @param element - The element that the client renders.
 */
export function hydrate(container: Element, element: ReactNode): Hydration {
	const onRecoverableError = vi.fn()

	const consoleError = vi.spyOn(console, 'error')

	let root: Root | undefined

	act(() => {
		root = unmountAtCleanup(hydrateRoot(container, element, { onRecoverableError }))
	})

	if (!root) throw new Error('expected a root')

	return { onRecoverableError, consoleError, root }
}

/**
 * Renders `element` on the server into a container on the body, then hydrates
 * the same element over that markup ({@link hydrate}).
 *
 * @returns The spies, the root, the container, and the server markup.
 */
export function hydrateServerRender(
	element: ReactNode,
): Hydration & { container: HTMLElement; html: string } {
	const html = renderToString(element)

	const container = attach(document.createElement('div'))

	container.innerHTML = html

	return { container, html, ...hydrate(container, element) }
}

/** The server markup of `element`, in a node outside the document. */
export function serverMarkup(element: ReactNode): HTMLElement {
	const markup = document.createElement('div')

	markup.innerHTML = renderToString(element)

	return markup
}

/**
 * Hydrates the server markup of `element` on a platform, and reads the
 * container before and after the hydration. The hydration must report no
 * mismatch. Use it for markup that the build writes for one platform and that
 * the client corrects after the hydration.
 *
 * @param element - The element that the server and the client render.
 * @param platform - The value that `navigator.platform` gives.
 * @param read - Reads the text to compare from the container. The default reads the text of the container.
 * @returns The text before and after the hydration.
 */
export const hydrateOnPlatform = vi.defineHelper(
	(
		element: ReactNode,
		platform: string,
		read: (container: Element) => string = (container) => container.textContent ?? '',
	): { before: string; after: string } => {
		vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)

		const container = attach(serverMarkup(element))

		const before = read(container)

		const { onRecoverableError } = hydrate(container, element)

		expect(onRecoverableError).not.toHaveBeenCalled()

		return { before, after: read(container) }
	},
)

/** The mark that {@link writeOtherDateText} puts at the end of each date text. */
export const OTHER_DATE_MARK = '~'

/**
 * Makes each date text of `Intl` differ from the text of the server, as the
 * date data of another JavaScript engine can, such as Safari on the client and
 * Node on the server. Each text gets {@link OTHER_DATE_MARK} at its end. Call it
 * after the server render and before the hydration. The setup of the tests
 * restores the spies after each case.
 */
export function writeOtherDateText(): void {
	const prototype = Intl.DateTimeFormat.prototype

	// The type of `format` is a method, but it is an accessor of the prototype.
	const accessors: { format: unknown } = prototype

	// The parts of a date join to the text of `format`, and the spy leaves them as they are.
	vi.spyOn(accessors, 'format', 'get').mockImplementation(function (this: unknown) {
		const formatter = this as Intl.DateTimeFormat

		return (date?: Date | number) =>
			`${formatter
				.formatToParts(date)
				.map((part) => part.value)
				.join('')}${OTHER_DATE_MARK}`
	})

	const formatRange = prototype.formatRange

	vi.spyOn(prototype, 'formatRange').mockImplementation(function (
		this: Intl.DateTimeFormat,
		start: Date | number | bigint,
		end: Date | number | bigint,
	) {
		return `${formatRange.call(this, start as Date, end as Date)}${OTHER_DATE_MARK}`
	})

	const toLocaleDateString = Date.prototype.toLocaleDateString

	vi.spyOn(Date.prototype, 'toLocaleDateString').mockImplementation(function (
		this: Date,
		...args: Parameters<Date['toLocaleDateString']>
	) {
		return `${toLocaleDateString.apply(this, args)}${OTHER_DATE_MARK}`
	})
}
