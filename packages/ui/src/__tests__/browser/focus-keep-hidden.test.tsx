import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { frames, renderUI, screen, waitFor } from '../helpers'

function Host({ rail }: { rail: boolean }) {
	const [root, setRoot] = useState<HTMLElement | null>(null)

	useFocusKeep(root)

	return (
		<section ref={setRoot} tabIndex={-1} aria-label="Viewer">
			{rail && <button type="button">Page 1</button>}
		</section>
	)
}

/**
 * The keep of a part that CSS hides before React removes it, as the thumbnail
 * rail of `PdfViewer` at a breakpoint. The browser blurs the hidden control
 * while it is still in the DOM. jsdom has no such blur.
 */
describe('useFocusKeep on a hidden element (real browser)', () => {
	it.each([
		['display', 'none'],
		['visibility', 'hidden'],
	])(
		'keeps the focus when `%s: %s` hides the focused control before its removal',
		async (property, value) => {
			const { rerender } = renderUI(<Host rail />)

			const button = screen.getByRole('button', { name: 'Page 1' })

			button.focus()

			await frames()

			button.style.setProperty(property, value)

			await waitFor(() => expect(document.body).toHaveFocus())

			rerender(<Host rail={false} />)

			await waitFor(() => expect(screen.getByRole('region', { name: 'Viewer' })).toHaveFocus())
		},
	)

	it('moves no focus after a blur that leaves the control in view', async () => {
		const { rerender } = renderUI(<Host rail />)

		const button = screen.getByRole('button', { name: 'Page 1' })

		button.focus()

		await frames()

		button.blur()

		await frames()

		rerender(<Host rail={false} />)

		await frames()

		expect(document.body).toHaveFocus()
	})
})
