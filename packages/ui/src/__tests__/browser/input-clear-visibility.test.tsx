import { Calendar } from 'lucide-react'
import type { CSSProperties } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { IconButton } from '../../components/icon-button'
import { Input } from '../../components/input'
import { getSlot, present, renderUI, screen, setupUser } from '../helpers'

/**
 * CSS shows the clear button of a clearable Input while the field holds a
 * value (`:placeholder-shown`). Thus the server paints it. A value that the
 * browser restores or a form reset writes shows it with no event.
 *
 * Rides the real browser because the claim is a computed style: jsdom loads no
 * stylesheet.
 */
const clearButton = () =>
	present(
		document.querySelector<HTMLButtonElement>('button[aria-label="Clear"]'),
		'the clear button',
	)

describe('the clear button of a clearable Input (real browser)', () => {
	it('hides while the field is empty, with no suffix and the width of a plain field', () => {
		const { container } = renderUI(
			<>
				<Input clearable aria-label="Photo" />
				<Input aria-label="Plain" />
			</>,
		)

		const [clearable, plain] = container.querySelectorAll('input')

		expect(clearButton()).not.toBeVisible()

		expect(getSlot(container, 'suffix')).not.toBeVisible()

		expect(clearable?.getBoundingClientRect().width).toBe(plain?.getBoundingClientRect().width)
	})

	it('shows while the field holds a value, and hides again after the clear', async () => {
		const user = setupUser()

		const { container } = renderUI(<Input clearable aria-label="Photo" />)

		await user.type(getSlot(container, 'input'), 'abc')

		expect(clearButton()).toBeVisible()

		await user.click(clearButton())

		expect(clearButton()).not.toBeVisible()
	})

	it('shows for a value that a script writes with no event, as a restored value is', () => {
		const { container } = renderUI(<Input clearable aria-label="Photo" />)

		getSlot<HTMLInputElement>(container, 'input').value = 'restored'

		expect(clearButton()).toBeVisible()
	})

	it('paints from the server markup, before any script runs', () => {
		const host = document.createElement('div')

		document.body.append(host)

		host.innerHTML = renderToString(<Input clearable defaultValue="seed" aria-label="Photo" />)

		expect(host.querySelector('button')).toBeVisible()

		host.remove()
	})

	it('keeps the suffix of the caller while the field is empty', () => {
		renderUI(<Input clearable suffix=".example.com" aria-label="Subdomain" />)

		expect(clearButton()).not.toBeVisible()

		expect(screen.getByText('.example.com')).toBeVisible()
	})

	it('keeps the touch gap of one control of the caller while the button hides', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<div style={{ '--touch-target-gap-x': '8px' } as CSSProperties}>
				<Input
					clearable
					suffix={<IconButton icon={Calendar} aria-label="Calendar" />}
					aria-label="Date"
				/>
			</div>,
		)

		const gap = () =>
			getComputedStyle(getSlot(container, 'suffix')).getPropertyValue('--touch-target-gap-x')

		expect(gap()).toBe('8px')

		await user.type(getSlot(container, 'input'), 'abc')

		// The clear button shows, so two controls touch.
		expect(gap()).toBe('0px')
	})

	it('follows a native form reset to the empty value and to defaultValue', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<form>
				<Input clearable defaultValue="seed" aria-label="Photo" />
				<button type="reset">Reset</button>
			</form>,
		)

		await user.click(clearButton())

		expect(clearButton()).not.toBeVisible()

		await user.click(screen.getByRole('button', { name: 'Reset' }))

		expect(getSlot(container, 'input')).toHaveValue('seed')

		expect(clearButton()).toBeVisible()
	})

	it('returns the focus to the input when a script resets the form while the button has it', async () => {
		const user = setupUser()

		const { container } = renderUI(
			<form>
				<Input clearable aria-label="Photo" />
			</form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'input')

		await user.type(input, 'abc')

		await user.tab()

		expect(clearButton()).toHaveFocus()

		input.form?.reset()

		await expect.poll(() => document.activeElement).toBe(input)
	})
})
