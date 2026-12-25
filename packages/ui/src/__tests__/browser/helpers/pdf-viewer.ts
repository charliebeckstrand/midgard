import { expect, onTestFinished, vi } from 'vitest'
import { servePdf } from '../../../__benchmarks__/browser/pdf-fixtures'
import { resetDocumentCache } from '../../../components/pdf-viewer/pdf-viewer-document-cache'
import { bySlot, present, setupUser, waitFor } from '../../helpers'
import { budget } from './wall-clock'

/**
 * Serves `bytes` as a PDF for the current test.
 *
 * @remarks
 * The blob URL and the document cache are shared state. When the test finishes, the helper
 * revokes the URL and empties the cache. The cleanup runs in `onTestFinished`, so it also runs
 * after a case that fails or times out.
 *
 * @param bytes - The bytes of the PDF.
 * @returns The blob URL, for the `src` of a viewer.
 */
export function servePdfFor(bytes: Uint8Array): string {
	const src = servePdf(bytes)

	onTestFinished(() => {
		URL.revokeObjectURL(src)

		resetDocumentCache()
	})

	return src
}

/**
 * Waits for the raster of the first page in the viewport of a viewer.
 *
 * @remarks
 * The viewport must show no error. The wait has a budget of 10 seconds, because pdf.js loads
 * its worker and its fonts on the first render.
 *
 * @param container - The element that holds the viewer.
 * @param ready - More checks on the raster. The wait runs them again until they pass.
 * @returns The raster of the page.
 */
export const pageImage = vi.defineHelper(
	(container: HTMLElement, ready?: (image: HTMLElement) => void): Promise<HTMLElement> =>
		waitFor(
			() => {
				const viewport = bySlot(container, 'pdf-viewer-viewport')

				expect(viewport?.querySelector('[role="alert"]')).toBeNull()

				const image = viewport?.querySelector<HTMLElement>('[data-slot="pdf-viewer-page-image"]')

				expect(image).not.toBeNull()

				ready?.(image as HTMLElement)

				return image as HTMLElement
			},
			{ timeout: budget(10_000) },
		),
)

/**
 * A blank page of white paper, as a data URL for the `src` of a page.
 *
 * @remarks
 * Forced colors do not change an image, so the page stays white in each palette. A mark over
 * the page then paints on a known color, which a test of contrast needs.
 *
 * @returns The PNG of a US Letter page at 72 dpi.
 */
export function whitePage(): string {
	const canvas = document.createElement('canvas')

	canvas.width = 612

	canvas.height = 792

	const context = canvas.getContext('2d')

	if (!context) throw new Error('expected a 2D context')

	context.fillStyle = '#ffffff'

	context.fillRect(0, 0, canvas.width, canvas.height)

	return canvas.toDataURL('image/png')
}

/** The parts of the search panel of a viewer, after {@link openSearch}. */
type SearchParts = {
	/** The frame of the field. */
	field: HTMLElement
	/** The position of the current match. */
	status: HTMLElement
	/** The previous step and the next step, or nothing for fewer than two matches. */
	steps: HTMLButtonElement[]
}

/**
 * Opens the search panel of a viewer and types `query` into its field.
 *
 * @remarks
 * The viewer must have a `src` or the text of its pages (`data`), so that the search is
 * offered. The helper waits until the search has read each page and the position shows text,
 * which can also say that nothing matches.
 *
 * @param container - The element that holds the viewer.
 * @param query - The text to type.
 * @returns The field, the position, and the steps.
 */
export const openSearch = vi.defineHelper(
	async (container: HTMLElement, query: string): Promise<SearchParts> => {
		const user = setupUser()

		// The control is disabled until the document has a page.
		const trigger = await waitFor(() => {
			const found = present<HTMLButtonElement>(
				bySlot(container, 'pdf-viewer-search-trigger'),
				'the search trigger',
			)

			expect(found.disabled).toBe(false)

			return found
		})

		await user.click(trigger)

		await user.keyboard(query)

		const status = await waitFor(() => {
			const found = present(bySlot(container, 'pdf-viewer-search-status'), 'the position')

			expect(found.textContent).not.toBe('')

			// The spinner is there while the search reads the pages.
			expect(bySlot(found, 'loading-spinner')).toBeNull()

			return found
		})

		const panel = present(bySlot(container, 'pdf-viewer-search'), 'the search panel')

		const field = present(bySlot(panel, 'control-frame'), 'the frame of the field')

		// The clear button of the field is an icon button too.
		const steps = [
			...panel.querySelectorAll<HTMLButtonElement>('button[data-slot="icon-button"]'),
		].filter((button) => !field.contains(button))

		return { field, status, steps }
	},
)
