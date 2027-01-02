import { expect, it } from 'vitest'
import { Lightbox } from '../../../components/lightbox'
import { getSlot, renderUI } from '../../helpers'

/**
 * The content of a `Lightbox` with details for a reader who asks for reduced motion: it still
 * fades, so that its text is not over that of the page. The fine half is
 * `../motion/lightbox-edge.test.tsx`.
 */
it('fades the content in after the scrim', async () => {
	renderUI(<Lightbox photos={[]} index={0} details={{ fallback: 'No photo', content: 'Tracks' }} />)

	const opacity = (slot: string) => Number(getComputedStyle(getSlot(document, slot)).opacity)

	expect(opacity('lightbox-details')).toBe(0)

	while (opacity('lightbox-details') === 0) await new Promise(requestAnimationFrame)

	expect(opacity('lightbox-backdrop')).toBeGreaterThan(0.3)

	await expect.poll(() => opacity('lightbox-details')).toBe(1)
})
