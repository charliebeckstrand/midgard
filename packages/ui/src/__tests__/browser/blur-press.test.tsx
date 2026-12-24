import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { DateInput } from '../../components/date-input'
import { Field, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import {
	PasswordConfirm,
	PasswordConfirmNew,
	PasswordConfirmRepeat,
} from '../../components/password-confirm'
import { Form } from '../../modules/form'
import { renderUI, screen } from '../helpers'

/**
 * A press on a control under a field blurs the field, and the message of the
 * blur moves the control down. The press must still give its click.
 *
 * Rides the real browser, because jsdom has no layout, so no element moves
 * away from the pointer.
 */
describe('press after a field that a blur marks invalid (real browser)', () => {
	it.each<[string, ReactNode, string]>([
		[
			'a Form field',
			<Field key="f">
				<Input name="f" aria-label="Field" />
				<Message name="f" />
			</Field>,
			'',
		],
		['a DateInput', <DateInput key="f" aria-label="Field" />, '05/0'],
		[
			'a PasswordConfirm',
			<PasswordConfirm key="f" warning="The passwords differ.">
				<PasswordConfirmNew aria-label="New" defaultValue="secret" />
				<PasswordConfirmRepeat aria-label="Field" />
			</PasswordConfirm>,
			'secre',
		],
	])('gives the click of a button below %s', async (_, field, text) => {
		const onClick = vi.fn()

		renderUI(
			<Form<{ f: string }> defaultValues={{ f: '' }} validate={{ f: () => 'Enter a value.' }}>
				{field}
				<button type="button" onClick={onClick}>
					Next
				</button>
			</Form>,
		)

		await userEvent.click(screen.getByLabelText('Field'))

		if (text) await userEvent.keyboard(text)

		const button = screen.getByRole('button', { name: 'Next' })

		const { top } = button.getBoundingClientRect()

		await userEvent.click(button)

		expect(onClick).toHaveBeenCalledOnce()

		expect(screen.getByLabelText('Field')).toBeInvalid()

		// The message moved the button, so the press had a target to lose.
		expect(button.getBoundingClientRect().top).toBeGreaterThan(top)
	})
})
