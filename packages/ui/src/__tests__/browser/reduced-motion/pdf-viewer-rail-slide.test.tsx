import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PdfViewerPage } from '../../../components/pdf-viewer'
import { PdfViewer } from '../../../components/pdf-viewer'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'

const pages: PdfViewerPage[] = Array.from({ length: 4 }, (_, index) => ({
	id: String(index),
	src: '',
	label: `Page ${index + 1}`,
	width: 612,
	height: 792,
}))

/**
 * Real-browser check of the thumbnail rail for a reader who asks for reduced
 * motion. The recipe gives the slide its transition only behind `motion-safe:`,
 * so the rail moves at once. The hold of the rail reads the transitions that
 * run, finds none, and rests the contents in the commit of the close. The hold
 * keeps no copy of the setting, so the CSS alone decides.
 * `pdf-viewer-rail-slide-reverse.test.tsx` of the `browser` instance holds the
 * slide for full motion.
 */
describe('pdf viewer rail under reduced motion (real browser)', () => {
	it('rests the rail contents with no slide, and shows them again', async () => {
		const user = userEvent.setup()

		const { container } = renderUI(
			<div style={{ width: 600, height: 500 }}>
				<PdfViewer pages={pages} thumbnails="rail" fit="width" className="h-full" />
			</div>,
		)

		const rail = getSlot(container, 'pdf-viewer-sidebar')

		const title = rail.querySelector<HTMLElement>(`[id="${rail.getAttribute('aria-labelledby')}"]`)

		if (!title) throw new Error('rail title did not render')

		const runs: string[] = []

		rail.addEventListener('transitionrun', (event) => {
			if (event.target === rail) runs.push((event as TransitionEvent).propertyName)
		})

		await user.click(screen.getByRole('button', { name: 'Hide thumbnails' }))

		await waitFor(() => expect(getComputedStyle(title).display).toBe('none'))

		await user.click(screen.getByRole('button', { name: 'Show thumbnails' }))

		await waitFor(() => expect(getComputedStyle(title).display).not.toBe('none'))

		expect(runs.filter((property) => property.startsWith('margin-'))).toEqual([])
	})
})
