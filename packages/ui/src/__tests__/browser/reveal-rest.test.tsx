import { describe, expect, it } from 'vitest'
import { Reveal } from '../../primitives/reveal'
import { renderUI, waitFor } from '../helpers'

/**
 * Real-browser check of Reveal's rest hold. Only the fallback rests:
 * once the reveal crossfade settles it sleeps in `<Activity mode="hidden">`
 * (`display: none`, skeleton pulse stopped). The content layer stays live in
 * every state so it, not the fallback, reserves the grid cell's block size:
 * the guarantee that keeps the swap free of layout shift. This needs a real
 * browser: jsdom never completes the Motion fade that sets the rest latch.
 */
describe('Reveal rest hold (real browser)', () => {
	it('keeps the content layer live and rests the fallback after a reveal', async () => {
		const { rerender } = renderUI(
			<Reveal loading fallback={<span data-testid="p">loading</span>}>
				<span data-testid="c">content</span>
			</Reveal>,
		)

		const getLayer = (testId: string) => {
			const layer = document.querySelector(`[data-testid="${testId}"]`)?.parentElement

			if (!layer) throw new Error(`${testId} layer did not render`)

			return layer
		}

		// Loading: the fallback shows and the content layer stays live in
		// flow (hidden by opacity, never `display: none`) so it reserves the box.
		expect(getComputedStyle(getLayer('p')).display).not.toBe('none')

		expect(getComputedStyle(getLayer('c')).display).not.toBe('none')

		rerender(
			<Reveal loading={false} fallback={<span data-testid="p">loading</span>}>
				<span data-testid="c">content</span>
			</Reveal>,
		)

		// The reveal leaves the content layer live and rests the fallback once
		// its fade-out lands.
		await waitFor(() => expect(getComputedStyle(getLayer('p')).display).toBe('none'))

		expect(getComputedStyle(getLayer('c')).display).not.toBe('none')
	})
})
