import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
	PasswordConfirm,
	PasswordConfirmNew,
	PasswordConfirmRepeat,
} from '../../components/password-confirm'
import { Form } from '../../modules/form'
import {
	act,
	ariaTargets,
	fireEvent,
	frame,
	present,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

/** The password input and the confirm input, in document order. */
function passwordInputs() {
	const [password, confirm] = document.querySelectorAll<HTMLInputElement>('input[type="password"]')

	return { password: password as HTMLInputElement, confirm: confirm as HTMLInputElement }
}

/** Types `password` into the first field, then `confirm` into the confirm field. */
function enter(password: string, confirm: string) {
	const inputs = passwordInputs()

	fireEvent.input(inputs.password, { target: { value: password } })

	fireEvent.change(inputs.confirm, { target: { value: confirm } })

	return inputs
}

/** Renders the two fields of a pair. A case changes only the props that it tests. */
function renderPair(
	rootProps: Omit<ComponentProps<typeof PasswordConfirm>, 'children'> = {},
	repeatProps: Omit<ComponentProps<typeof PasswordConfirmRepeat>, 'name'> = {},
) {
	return renderUI(
		<PasswordConfirm {...rootProps}>
			<PasswordConfirmNew name="password" />
			<PasswordConfirmRepeat name="confirm" {...repeatProps} />
		</PasswordConfirm>,
	)
}

describe('PasswordConfirm autocomplete', () => {
	it('gives both fields the new-password token', () => {
		renderPair()

		const { password, confirm } = passwordInputs()

		// A password manager offers a new password only on this token (WCAG 1.3.5).
		expect(password).toHaveAttribute('autocomplete', 'new-password')

		expect(confirm).toHaveAttribute('autocomplete', 'new-password')
	})

	it('lets a caller override the token', () => {
		renderUI(
			<PasswordConfirm>
				<PasswordConfirmNew name="password" autoComplete="off" />
				<PasswordConfirmRepeat name="confirm" autoComplete="off" />
			</PasswordConfirm>,
		)

		const { password, confirm } = passwordInputs()

		expect(password).toHaveAttribute('autocomplete', 'off')

		expect(confirm).toHaveAttribute('autocomplete', 'off')
	})
})

describe('PasswordConfirmRepeat', () => {
	it('records the value when the caller onChange prevents the default', () => {
		// CONVENTIONS.md §3.9: the caller's handler runs first, and its
		// preventDefault() cannot keep the value from the mismatch coordinator.
		const onChange = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

		renderPair({}, { onChange })

		const { confirm } = enter('abc', 'abcd')

		expect(onChange).toHaveBeenCalledOnce()

		expect(confirm).toHaveAttribute('data-warning', '')
	})

	it('describes the confirm input by the warning while the mismatch holds', () => {
		renderPair({ warning: 'Passwords do not match' })

		const { confirm } = enter('abc', 'abcd')

		// The warning id joins the input's aria-describedby, so focusing the
		// invalid field announces the reason, not a bare "invalid".
		const warning = ariaTargets(confirm, 'aria-describedby').at(-1)

		expect(warning).toHaveTextContent('Passwords do not match')

		// Matching again drops both the warning and the reference.
		fireEvent.change(confirm, { target: { value: 'abc' } })

		expect(confirm).not.toHaveAttribute('aria-describedby')
	})

	it('resets the coordinator when the confirm input unmounts', () => {
		const { rerender } = renderPair({ warning: 'Passwords do not match' })

		enter('abc', 'abcd')

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		// Unmounting the confirm field clears the stale confirm value/name;
		// the warning must not keep reporting a mismatch against nothing.
		rerender(
			<PasswordConfirm warning="Passwords do not match">
				<PasswordConfirmNew name="password" />
			</PasswordConfirm>,
		)

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})
})

describe('PasswordConfirm warning rendering', () => {
	it('keeps the live region mounted so the warning changes its children', () => {
		renderPair({ warning: 'Passwords do not match' })

		// The region is in the tree before it holds text. A live region that enters
		// the DOM together with its content does not announce.
		const region = screen.getByRole('status')

		expect(region).toBeEmptyDOMElement()

		enter('abc', 'abcd')

		// The same element, with new children: that change is what announces.
		expect(screen.getByRole('status')).toBe(region)

		expect(region).toHaveTextContent('Passwords do not match')
	})

	it.each([
		['true when passwords match', 'abc', true],
		['false when passwords diverge', 'abd', false],
	])('calls onMatchChange with %s', (_name, confirm, expected) => {
		const onMatchChange = vi.fn()

		renderPair({ onMatchChange })

		enter('abc', confirm)

		expect(onMatchChange).toHaveBeenCalledWith(expected)
	})

	it.each([
		['a partial value', 'ab'],
		['an empty value', ''],
	])('calls onMatchChange with false when the confirm field goes back to %s', (_name, confirm) => {
		const onMatchChange = vi.fn()

		renderPair({ onMatchChange })

		const inputs = enter('abc', 'abc')

		expect(onMatchChange).toHaveBeenLastCalledWith(true)

		fireEvent.change(inputs.confirm, { target: { value: confirm } })

		expect(onMatchChange).toHaveBeenLastCalledWith(false)

		expect(onMatchChange).toHaveBeenCalledTimes(2)
	})
})

describe('PasswordConfirm partial confirmation', () => {
	it('warns about a short confirmation when the focus leaves the field', async () => {
		const onMatchChange = vi.fn()

		renderPair({ warning: 'Passwords do not match', onMatchChange })

		const user = setupUser()

		const { password, confirm } = passwordInputs()

		await user.type(password, 'abcd')

		await user.type(confirm, 'ab')

		// The window blurs the input, which stays the active element.
		fireEvent.blur(confirm)

		expect(confirm).not.toHaveAttribute('aria-invalid')

		expect(onMatchChange).not.toHaveBeenCalled()

		await user.tab()

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		expect(confirm).toHaveAttribute('aria-invalid', 'true')

		expect(onMatchChange.mock.calls).toEqual([[false]])

		// The reader comes back to finish the entry, so the grace period starts again.
		await user.type(confirm, 'c')

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})

	it('gives no warning when the reader shows a short confirmation to check it', async () => {
		renderPair({ warning: 'Passwords do not match' })

		const user = setupUser()

		const { password, confirm } = passwordInputs()

		await user.type(password, 'abcd')

		await user.type(confirm, 'ab')

		const [, reveal] = screen.getAllByRole('button', { name: 'Show password' })

		await user.click(present(reveal, 'reveal button'))

		expect(confirm).toHaveAttribute('type', 'text')

		expect(confirm).toHaveFocus()

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})

	it('warns when the caller prevents the default of the blur', async () => {
		renderPair({ warning: 'Passwords do not match' }, { onBlur: (event) => event.preventDefault() })

		const user = setupUser()

		const { password, confirm } = passwordInputs()

		await user.type(password, 'abcd')

		await user.type(confirm, 'ab')

		await user.tab()

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()
	})

	it('gives no warning when the focus leaves an empty confirmation', async () => {
		renderPair({ warning: 'Passwords do not match' })

		const user = setupUser()

		const { password, confirm } = passwordInputs()

		await user.type(password, 'abcd')

		await user.click(confirm)

		await user.tab()

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})
})

describe('PasswordConfirm form error', () => {
	it('gives the place of the warning to an error of the confirm field', async () => {
		renderUI(
			<Form
				validateOn="touched"
				defaultValues={{ password: 'abc', confirm: '' }}
				validate={{ confirm: () => 'Use a longer password' }}
			>
				<PasswordConfirm warning="Passwords do not match">
					<PasswordConfirmNew name="password" />
					<PasswordConfirmRepeat name="confirm" />
				</PasswordConfirm>
			</Form>,
		)

		const user = setupUser()

		const { confirm } = passwordInputs()

		await user.type(confirm, 'abd')

		expect(confirm).toHaveAttribute('data-warning')

		// The blur validates the field, so its error replaces the warning.
		await user.tab()

		expect(confirm).toHaveAttribute('aria-invalid', 'true')

		expect(confirm).not.toHaveAttribute('data-warning')

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})
})

describe('PasswordConfirm values', () => {
	it('clears the warning when the form resets', async () => {
		renderUI(
			<Form defaultValues={{ password: '', confirm: '' }}>
				<PasswordConfirm warning="Passwords do not match">
					<PasswordConfirmNew name="password" />
					<PasswordConfirmRepeat name="confirm" />
				</PasswordConfirm>
				<button type="reset">Reset</button>
			</Form>,
		)

		enter('abc', 'abd')

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Reset' })))

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})

	it('compares seeded form values without a keystroke', () => {
		const onMatchChange = vi.fn()

		renderUI(
			<Form defaultValues={{ password: 'abc', confirm: 'abd' }}>
				<PasswordConfirm warning="Passwords do not match" onMatchChange={onMatchChange}>
					<PasswordConfirmNew name="password" />
					<PasswordConfirmRepeat name="confirm" />
				</PasswordConfirm>
			</Form>,
		)

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		expect(onMatchChange).toHaveBeenCalledWith(false)
	})

	it('compares the text that a bound field shows when the form value is not a string', () => {
		// The bound field shows `''` for a non-string value (CONVENTIONS.md §7.2),
		// so the coordinator compares `''`, not `'1234'`.
		const onMatchChange = vi.fn()

		renderUI(
			<Form defaultValues={{ password: 1234, confirm: '1234' }}>
				<PasswordConfirm warning="Passwords do not match" onMatchChange={onMatchChange}>
					<PasswordConfirmNew name="password" />
					<PasswordConfirmRepeat name="confirm" />
				</PasswordConfirm>
			</Form>,
		)

		const { password } = passwordInputs()

		expect(password).toHaveValue('')

		expect(onMatchChange).not.toHaveBeenCalled()

		fireEvent.input(password, { target: { value: '1234' } })

		expect(onMatchChange).toHaveBeenLastCalledWith(true)
	})

	it('compares controlled values and their updates', () => {
		const { rerender } = renderUI(
			<PasswordConfirm warning="Passwords do not match">
				<PasswordConfirmNew value="abc" onChange={() => {}} />
				<PasswordConfirmRepeat value="abd" onChange={() => {}} />
			</PasswordConfirm>,
		)

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		rerender(
			<PasswordConfirm warning="Passwords do not match">
				<PasswordConfirmNew value="abc" onChange={() => {}} />
				<PasswordConfirmRepeat value="abc" onChange={() => {}} />
			</PasswordConfirm>,
		)

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})

	it('compares seeded default values', () => {
		renderUI(
			<PasswordConfirm warning="Passwords do not match">
				<PasswordConfirmNew defaultValue="abc" />
				<PasswordConfirmRepeat defaultValue="abd" />
			</PasswordConfirm>,
		)

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()
	})

	it('reads the reverted value after a native form reset', async () => {
		renderUI(
			<form>
				<PasswordConfirm warning="Passwords do not match">
					<PasswordConfirmNew />
					<PasswordConfirmRepeat />
				</PasswordConfirm>
				<button type="reset">Reset</button>
			</form>,
		)

		enter('abc', 'abd')

		expect(screen.getByText('Passwords do not match')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		// The browser reverts the inputs after the event; the parts read them on
		// the next frame.
		await act(frame)

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})

	it('ignores other inputs inside the coordinator', () => {
		renderUI(
			<PasswordConfirm warning="Passwords do not match">
				<input aria-label="Username" />
				<input type="checkbox" aria-label="Remember me" />
				<PasswordConfirmNew />
				<PasswordConfirmRepeat />
			</PasswordConfirm>,
		)

		enter('abc', 'abc')

		fireEvent.input(screen.getByLabelText('Username'), { target: { value: 'charlie' } })

		fireEvent.click(screen.getByLabelText('Remember me'))

		expect(screen.queryByText('Passwords do not match')).not.toBeInTheDocument()
	})
})

describe('PasswordConfirm visible', () => {
	// One state of the caller reveals both fields, because each part gives
	// `visible` to its PasswordInput.
	it('reveals both fields from one controlled flag', () => {
		const { rerender } = renderUI(
			<PasswordConfirm>
				<PasswordConfirmNew aria-label="Password" visible={false} />
				<PasswordConfirmRepeat aria-label="Confirm password" visible={false} />
			</PasswordConfirm>,
		)

		expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password')

		rerender(
			<PasswordConfirm>
				<PasswordConfirmNew aria-label="Password" visible />
				<PasswordConfirmRepeat aria-label="Confirm password" visible />
			</PasswordConfirm>,
		)

		expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text')

		expect(screen.getByLabelText('Confirm password')).toHaveAttribute('type', 'text')
	})
})
