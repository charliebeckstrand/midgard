import { describe, expect, it } from 'vitest'
import { Reveal } from '../../../primitives/reveal'
import { renderUI, waitFor } from '../../helpers'

/**
 * Real-Motion check of the Reveal crossfade. The other suites mock
 * `motion/react`, and the mock shows no opacity. These cases wait for the
 * crossfade to land and read the computed style of each layer.
 */
describe('Reveal crossfade (real Motion)', () => {
	const reveal = (ready: boolean) => (
		<Reveal loading={!ready} fallback={<span data-testid="p">loading</span>}>
			<span data-testid="c">content</span>
		</Reveal>
	)

	const getLayer = (testId: string) => {
		const layer = document.querySelector(`[data-testid="${testId}"]`)?.parentElement

		if (!layer) throw new Error(`${testId} layer did not render`)

		return layer
	}

	it('renders no fallback for a reveal that mounts loaded', () => {
		renderUI(reveal(true))

		expect(document.querySelector('[data-testid="p"]')).toBeNull()

		expect(getComputedStyle(getLayer('c')).opacity).toBe('1')
	})

	it('fades the fallback in when a reveal that mounted loaded starts loading', async () => {
		const { rerender } = renderUI(reveal(true))

		rerender(reveal(false))

		// The fallback mounts at the hidden target, so it fades in. Motion renders
		// an opacity of 0 on mount as 0.001, which nothing shows.
		expect(getComputedStyle(getLayer('p')).opacity).toBe('0.001')

		// A fallback that first mounted in a hidden Activity stayed at opacity 0
		// while the content faded out, so the box showed neither layer.
		await waitFor(() => {
			expect(getComputedStyle(getLayer('p')).opacity).toBe('1')

			expect(getComputedStyle(getLayer('c')).opacity).toBe('0')
		})
	})

	// The content layer stays in the layout in each state, so it, not the
	// fallback, holds the block size of the cell. The swap then causes no
	// layout shift.
	it('fades the fallback back in after a reveal from loading', async () => {
		const { rerender } = renderUI(reveal(false))

		expect(getComputedStyle(getLayer('p')).display).not.toBe('none')

		expect(getComputedStyle(getLayer('c')).display).not.toBe('none')

		rerender(reveal(true))

		await waitFor(() => expect(getComputedStyle(getLayer('p')).display).toBe('none'))

		expect(getComputedStyle(getLayer('c')).display).not.toBe('none')

		rerender(reveal(false))

		await waitFor(() => {
			expect(getComputedStyle(getLayer('p')).opacity).toBe('1')

			expect(getComputedStyle(getLayer('c')).opacity).toBe('0')
		})
	})
})
