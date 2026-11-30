import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { ReadyReveal } from '../../primitives/ready-reveal'
import { renderUI, waitFor } from '../helpers'

/**
 * Real-browser check of ReadyReveal's focus rescue. When `ready` flips, the
 * deactivating layer goes `inert` and the browser drops any focus it held to
 * <body>; the primitive should hand that focus to the revealed layer instead.
 * This needs a real browser: jsdom does not model `inert`'s focus behavior.
 */
describe('ReadyReveal focus rescue (real browser)', () => {
	it('moves focus to the revealed layer when the focused placeholder goes inert', async () => {
		const { container, rerender } = renderUI(
			<ReadyReveal
				ready={false}
				placeholder={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action">
					content
				</button>
			</ReadyReveal>,
		)

		const placeholderAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="placeholder-action"]',
		)

		if (!placeholderAction) throw new Error('placeholder action did not render')

		placeholderAction.focus()

		expect(document.activeElement).toBe(placeholderAction)

		// Flip to ready without a click (a click would move focus off the
		// placeholder itself): the placeholder layer becomes inert.
		rerender(
			<ReadyReveal
				ready
				placeholder={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action">
					content
				</button>
			</ReadyReveal>,
		)

		const contentAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="content-action"]',
		)

		await waitFor(() => expect(document.activeElement).toBe(contentAction))
	})

	it('skips a hidden input of the revealed layer for the first tab stop', async () => {
		const reveal = (ready: boolean) => (
			<ReadyReveal
				ready={ready}
				placeholder={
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
			</ReadyReveal>
		)

		const { container, rerender } = renderUI(reveal(false))

		container.querySelector<HTMLButtonElement>('[data-testid="placeholder-action"]')?.focus()

		rerender(reveal(true))

		const contentAction = container.querySelector('[data-testid="content-action"]')

		await waitFor(() => expect(document.activeElement).toBe(contentAction))
	})

	// The record of the last focus must not outlive the focus. A reader who
	// focused the content and then clicked the page background has left the
	// reveal, and a later return to unready must not pull the focus back.
	it('leaves a focus that left the reveal before the flip', async () => {
		const reveal = (ready: boolean) => (
			<>
				<ReadyReveal
					ready={ready}
					placeholder={
						<button type="button" data-testid="placeholder-action">
							placeholder
						</button>
					}
				>
					<button type="button" data-testid="content-action">
						content
					</button>
				</ReadyReveal>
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
			<ReadyReveal
				ready={ready}
				placeholder={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<button type="button" data-testid="content-action" disabled={!ready}>
					content
				</button>
			</ReadyReveal>
		)

		const { container, rerender } = renderUI(reveal(true))

		container.querySelector<HTMLButtonElement>('[data-testid="content-action"]')?.focus()

		rerender(reveal(false))

		const placeholderAction = container.querySelector('[data-testid="placeholder-action"]')

		await waitFor(() => expect(document.activeElement).toBe(placeholderAction))
	})
})
