import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Reveal } from '../../primitives/reveal'
import { renderUI, waitFor } from '../helpers'

/**
 * Real-browser check of Reveal's focus rescue. When `loading` flips, the
 * deactivating layer goes `inert` and the browser drops any focus it held to
 * <body>; the primitive should hand that focus to the revealed layer instead.
 * This needs a real browser: jsdom does not model `inert`'s focus behavior.
 */
describe('Reveal focus rescue (real browser)', () => {
	it('moves focus to the revealed layer when the focused fallback goes inert', async () => {
		const { container, rerender } = renderUI(
			<Reveal
				loading
				fallback={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action">
					content
				</button>
			</Reveal>,
		)

		const placeholderAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="placeholder-action"]',
		)

		if (!placeholderAction) throw new Error('fallback action did not render')

		placeholderAction.focus()

		expect(document.activeElement).toBe(placeholderAction)

		// Turn loading off without a click (a click would move focus off the
		// fallback itself): the fallback layer becomes inert.
		rerender(
			<Reveal
				loading={false}
				fallback={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action">
					content
				</button>
			</Reveal>,
		)

		const contentAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="content-action"]',
		)

		await waitFor(() => expect(document.activeElement).toBe(contentAction))
	})

	it('skips a hidden input of the revealed layer for the first tab stop', async () => {
		const reveal = (ready: boolean) => (
			<Reveal
				loading={!ready}
				fallback={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<form>
					<input type="hidden" name="id" value="7" />
					<button type="submit" data-testid="content-action">
						Save
					</button>
				</form>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(false))

		container.querySelector<HTMLButtonElement>('[data-testid="placeholder-action"]')?.focus()

		rerender(reveal(true))

		const contentAction = container.querySelector('[data-testid="content-action"]')

		await waitFor(() => expect(document.activeElement).toBe(contentAction))
	})

	// The record of the last focus must not outlive the focus. A reader who
	// focused the content and then clicked the page background has left the
	// reveal, and a later return to loading must not pull the focus back.
	it('leaves a focus that left the reveal before the flip', async () => {
		const reveal = (ready: boolean) => (
			<>
				<Reveal
					loading={!ready}
					fallback={
						<button type="button" data-testid="placeholder-action">
							placeholder
						</button>
					}
				>
					<button type="button" data-testid="content-action">
						content
					</button>
				</Reveal>
				<p data-testid="background">page text</p>
			</>
		)

		const { container, rerender } = renderUI(reveal(true))

		const contentAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="content-action"]',
		)

		const background = container.querySelector<HTMLElement>('[data-testid="background"]')

		if (!contentAction || !background) throw new Error('the reveal did not render')

		contentAction.focus()

		// A press on text of the page moves the focus to the body.
		await userEvent.click(background)

		expect(document.activeElement).toBe(document.body)

		rerender(reveal(false))

		// Two frames: the effect and any focus fixup have run.
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

		expect(document.activeElement).toBe(document.body)
	})

	it('still moves a focus that the flip dropped from a disabled control', async () => {
		const reveal = (ready: boolean) => (
			<Reveal
				loading={!ready}
				fallback={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action" disabled={!ready}>
					content
				</button>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(true))

		container.querySelector<HTMLButtonElement>('[data-testid="content-action"]')?.focus()

		rerender(reveal(false))

		const placeholderAction = container.querySelector('[data-testid="placeholder-action"]')

		await waitFor(() => expect(document.activeElement).toBe(placeholderAction))
	})
})
