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

	// A skeleton has no tab stop. The root holds the focus of the content while
	// it loads, so the focus does not fall to the body (WCAG 2.4.3).
	it('holds the focus on the root when the fallback has no tab stop', async () => {
		const reveal = (ready: boolean) => (
			<Reveal loading={!ready} fallback={<div data-testid="skeleton" />}>
				<button type="button" data-testid="content-action">
					content
				</button>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(true))

		const root = container.querySelector<HTMLElement>('[data-slot="reveal"]')

		const contentAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="content-action"]',
		)

		if (!root || !contentAction) throw new Error('the reveal did not render')

		expect(root).not.toHaveAttribute('tabindex')

		contentAction.focus()

		rerender(reveal(false))

		await waitFor(() => expect(document.activeElement).toBe(root))

		expect(root).toHaveAttribute('tabindex', '-1')

		rerender(reveal(true))

		await waitFor(() => expect(document.activeElement).toBe(contentAction))

		// The root is a focus target only while it holds the focus.
		expect(root).not.toHaveAttribute('tabindex')
	})

	it('keeps the focus on the root when the content has no tab stop either', async () => {
		const reveal = (ready: boolean, enabled: boolean) => (
			<Reveal loading={!ready} fallback={<div data-testid="skeleton" />}>
				<button type="button" data-testid="content-action" disabled={!enabled}>
					content
				</button>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(true, true))

		const root = container.querySelector<HTMLElement>('[data-slot="reveal"]')

		container.querySelector<HTMLButtonElement>('[data-testid="content-action"]')?.focus()

		rerender(reveal(false, true))

		await waitFor(() => expect(document.activeElement).toBe(root))

		// The content loads with no tab stop, so the root keeps the focus, also
		// through a second load.
		rerender(reveal(true, false))

		rerender(reveal(false, false))

		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

		expect(document.activeElement).toBe(root)
	})

	// A consumer `tabIndex` makes the root a focus target of its own. A focus
	// that the reader put on the root is not a hold, so a flip leaves it.
	it('leaves a focus on a root that the consumer made focusable', async () => {
		const reveal = (ready: boolean) => (
			<Reveal
				loading={!ready}
				tabIndex={0}
				fallback={
					<button type="button" data-testid="placeholder-action">
						placeholder
					</button>
				}
			>
				<p>content</p>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(true))

		const root = container.querySelector<HTMLElement>('[data-slot="reveal"]')

		if (!root) throw new Error('the reveal did not render')

		root.focus()

		rerender(reveal(false))

		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

		expect(document.activeElement).toBe(root)

		expect(root).toHaveAttribute('tabindex', '0')
	})

	// The window loses the focus on a switch of tab or window. The root then
	// gets a blur, but it is still the active element of the document.
	it('keeps the hold through a blur of the window', async () => {
		const reveal = (ready: boolean) => (
			<Reveal loading={!ready} fallback={<div data-testid="skeleton" />}>
				<button type="button" data-testid="content-action">
					content
				</button>
			</Reveal>
		)

		const { container, rerender } = renderUI(reveal(true))

		const root = container.querySelector<HTMLElement>('[data-slot="reveal"]')

		const contentAction = container.querySelector<HTMLButtonElement>(
			'[data-testid="content-action"]',
		)

		if (!root || !contentAction) throw new Error('the reveal did not render')

		contentAction.focus()

		rerender(reveal(false))

		await waitFor(() => expect(document.activeElement).toBe(root))

		root.dispatchEvent(new FocusEvent('blur'))

		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))

		expect(root).toHaveAttribute('tabindex', '-1')

		rerender(reveal(true))

		await waitFor(() => expect(document.activeElement).toBe(contentAction))
	})

	it('drops the focus target of the root when the focus leaves it', async () => {
		const reveal = (ready: boolean) => (
			<>
				<Reveal loading={!ready} fallback={<div data-testid="skeleton" />}>
					<button type="button" data-testid="content-action">
						content
					</button>
				</Reveal>
				<button type="button" data-testid="after">
					after
				</button>
			</>
		)

		const { container, rerender } = renderUI(reveal(true))

		const root = container.querySelector<HTMLElement>('[data-slot="reveal"]')

		if (!root) throw new Error('the reveal did not render')

		container.querySelector<HTMLButtonElement>('[data-testid="content-action"]')?.focus()

		rerender(reveal(false))

		await waitFor(() => expect(document.activeElement).toBe(root))

		await userEvent.tab()

		expect(document.activeElement).toBe(container.querySelector('[data-testid="after"]'))

		await waitFor(() => expect(root).not.toHaveAttribute('tabindex'))
	})
})
