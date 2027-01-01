import type { KeyboardEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Rating } from '../../components/rating'
import { bySlot, fireEvent, frames, present, renderUI } from '../helpers'

/**
 * Space on the current score clears a Rating, so the keyboard does what a click does (WCAG 2.1.1).
 * The file runs in the real browser, because Chromium sends no click for Space on a checked radio,
 * and jsdom has no such rule.
 */
describe('Rating clear key (real browser)', () => {
	const score = (container: HTMLElement) =>
		container.querySelector<HTMLInputElement>('input:checked')?.value ?? null

	it.each([1, 0.5] as const)(
		'clears the score on Space at a step of %s, and keeps the focus',
		async (step) => {
			const report = vi.fn()

			const { container } = renderUI(
				<Rating aria-label="Score" step={step} defaultValue={3} onValueChange={report} />,
			)

			await userEvent.keyboard('{Tab}')

			const star = document.activeElement

			await userEvent.keyboard('[Space]')

			await frames()

			expect(report.mock.calls).toEqual([[null]])

			expect(score(container)).toBeNull()

			expect(bySlot(container, 'rating-fill')).toBeNull()

			expect(document.activeElement).toBe(star)

			// The next Space sets the score of the focused star again.
			await userEvent.keyboard('[Space]')

			await frames()

			expect(report.mock.calls).toEqual([[null], [3]])

			expect(score(container)).toBe('3')
		},
	)

	it.each([
		['clearable is off', { clearable: false }, '[Space]'],
		['the key has a browser modifier', {}, '{Control>}[Space]{/Control}'],
		['the modifier of the key goes up first', {}, '{Control>}[Space>]{/Control}[/Space]'],
		[
			'the consumer cancels the press',
			{ onKeyDown: (event: KeyboardEvent) => event.preventDefault() },
			'[Space]',
		],
		[
			'the consumer cancels the release',
			{ onKeyUp: (event: KeyboardEvent) => event.preventDefault() },
			'[Space]',
		],
	] as const)('keeps the score when %s', async (_case, props, keys) => {
		const report = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" defaultValue={3} onValueChange={report} {...props} />,
		)

		await userEvent.keyboard('{Tab}')

		await userEvent.keyboard(keys)

		await frames()

		expect(report).not.toHaveBeenCalled()

		expect(score(container)).toBe('3')
	})

	it('keeps the score when the press of Space started on a different control', async () => {
		const report = vi.fn()

		const { container } = renderUI(
			<>
				<button type="button">Before</button>
				<Rating aria-label="Score" defaultValue={3} onValueChange={report} />
			</>,
		)

		await userEvent.keyboard('{Tab}[Space>]{Tab}[/Space]')

		await frames()

		expect(document.activeElement).toBe(container.querySelector('input:checked'))

		expect(report).not.toHaveBeenCalled()
	})

	it('forgets a press of Space whose focus left the row', async () => {
		const report = vi.fn()

		const { container } = renderUI(
			<>
				<button type="button">Before</button>
				<Rating aria-label="Score" defaultValue={3} onValueChange={report} />
			</>,
		)

		const star = present(container.querySelector<HTMLInputElement>('input:checked'), 'the star')

		star.focus()

		await userEvent.keyboard('[Space>]')

		star.blur()

		// The focus comes back while the key is still down.
		star.focus()

		await userEvent.keyboard('[/Space]')

		await frames()

		expect(report).not.toHaveBeenCalled()
	})

	it('does not take the repeat of a held Space as a press', () => {
		const report = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" defaultValue={3} onValueChange={report} />,
		)

		const star = present(container.querySelector('input:checked'), 'the star')

		fireEvent.keyDown(star, { key: ' ', repeat: true })

		fireEvent.keyUp(star, { key: ' ' })

		expect(report).not.toHaveBeenCalled()
	})

	it('keeps the score that an arrow key sets while Space is down', async () => {
		const report = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" defaultValue={3} onValueChange={report} />,
		)

		await userEvent.keyboard('{Tab}[Space>]{ArrowRight}[/Space]')

		await frames()

		expect(report.mock.calls).toEqual([[4]])

		expect(score(container)).toBe('4')
	})
})
