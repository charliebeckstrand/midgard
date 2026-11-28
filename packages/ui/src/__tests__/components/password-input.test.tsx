import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { PasswordInput } from '../../components/password-input'
import { bySlot, renderUI, screen, setupUser } from '../helpers'

describe('PasswordInput', () => {
	it('renders an input with type password by default', () => {
		const { container } = renderUI(<PasswordInput />)

		const input = bySlot(container, 'password-input')

		expect(input).toBeInTheDocument()

		expect(input).toHaveAttribute('type', 'password')
	})

	it('reveals the value from a pressed-state toggle with a fixed name', async () => {
		const { container } = renderUI(<PasswordInput />)

		const user = setupUser()

		const toggle = screen.getByRole('button', { name: 'Show password' })

		// APG toggle pattern: aria-pressed conveys the state while the
		// accessible name stays fixed.
		expect(toggle).toBeUnpressed()

		await user.click(toggle)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')

		expect(toggle).toBePressed()

		expect(toggle).toHaveAccessibleName('Show password')
	})

	it('keeps the tooltip text equal to the fixed name in both states', async () => {
		renderUI(<PasswordInput />)

		const user = setupUser()

		const toggle = screen.getByRole('button', { name: 'Show password' })

		// The keyboard focus opens the tooltip, the visible label of the icon
		// button. Its text must agree with the name (WCAG 2.5.3).
		await user.tab()

		await user.tab()

		expect(toggle).toHaveFocus()

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Show password')

		await user.keyboard('{Enter}')

		expect(toggle).toBePressed()

		expect(await screen.findByRole('tooltip')).toHaveTextContent('Show password')

		expect(screen.queryByText('Hide password')).toBeNull()
	})

	it('disables the toggle when the input is disabled', () => {
		renderUI(<PasswordInput disabled />)

		expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('disables the toggle when disabled comes from Control context', () => {
		renderUI(
			<Control disabled>
				<PasswordInput />
			</Control>,
		)

		expect(screen.getByRole('button', { name: 'Show password' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	it('keeps the toggle enabled when the input is read-only', async () => {
		const { container } = renderUI(<PasswordInput readOnly />)

		const user = setupUser()

		const toggle = screen.getByRole('button', { name: 'Show password' })

		expect(toggle).not.toHaveAttribute('aria-disabled')

		// readOnly means viewable-but-not-editable; revealing still works.
		await user.click(toggle)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')
	})

	it('re-masks a revealed value while disabled and restores it on re-enable', async () => {
		const { container, rerender } = renderUI(<PasswordInput />)

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Show password' }))

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')

		rerender(<PasswordInput disabled />)

		const input = bySlot(container, 'password-input')

		expect(input).toHaveAttribute('type', 'password')

		expect(screen.getByRole('button', { name: 'Show password' })).toBeUnpressed()

		rerender(<PasswordInput />)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')
	})
})

describe('PasswordInput onVisibleChange', () => {
	it('reports the reveal and the re-mask from the suffix toggle', async () => {
		const user = setupUser()

		const onVisibleChange = vi.fn()

		renderUI(<PasswordInput onVisibleChange={onVisibleChange} />)

		// A masked field is the rest state, not a transition.
		expect(onVisibleChange).not.toHaveBeenCalled()

		const toggle = screen.getByRole('button', { name: 'Show password' })

		await user.click(toggle)

		expect(onVisibleChange).toHaveBeenCalledExactlyOnceWith(true)

		await user.click(toggle)

		expect(onVisibleChange).toHaveBeenLastCalledWith(false)

		expect(onVisibleChange).toHaveBeenCalledTimes(2)
	})

	// The field re-masks when it goes out of play, and the report follows what is
	// actually on screen rather than the toggle's own flag.
	it('reports the re-mask when the field becomes disabled while revealed', async () => {
		const user = setupUser()

		const onVisibleChange = vi.fn()

		const { rerender } = renderUI(<PasswordInput onVisibleChange={onVisibleChange} />)

		await user.click(screen.getByRole('button', { name: 'Show password' }))

		expect(onVisibleChange).toHaveBeenLastCalledWith(true)

		rerender(<PasswordInput disabled onVisibleChange={onVisibleChange} />)

		expect(onVisibleChange).toHaveBeenLastCalledWith(false)
	})

	// Without the toggle, only `visible` and the disabled state change the
	// reveal; the cases below cover them, and the first case above covers the
	// silence at mount.
	it('renders no toggle to report from when suppressed', () => {
		renderUI(<PasswordInput showToggle={false} />)

		expect(screen.queryByRole('button', { name: 'Show password' })).not.toBeInTheDocument()
	})
})

describe('PasswordInput visible', () => {
	it('starts revealed from defaultVisible and keeps the toggle in charge', async () => {
		const user = setupUser()

		const { container } = renderUI(<PasswordInput defaultVisible />)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')

		await user.click(screen.getByRole('button', { name: 'Show password' }))

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'password')
	})

	// A controlled owner gets the request and decides. A refused request
	// changes nothing on screen, and the next click asks again.
	it('reports the request of the toggle and shows only the controlled value', async () => {
		const user = setupUser()

		const onVisibleChange = vi.fn()

		const { container, rerender } = renderUI(
			<PasswordInput visible={false} onVisibleChange={onVisibleChange} />,
		)

		const toggle = screen.getByRole('button', { name: 'Show password' })

		await user.click(toggle)

		expect(onVisibleChange).toHaveBeenCalledExactlyOnceWith(true)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'password')

		await user.click(toggle)

		expect(onVisibleChange).toHaveBeenCalledTimes(2)

		expect(onVisibleChange).toHaveBeenLastCalledWith(true)

		rerender(<PasswordInput visible onVisibleChange={onVisibleChange} />)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')

		expect(toggle).toBePressed()

		// A change of `visible` from the owner is not a request.
		expect(onVisibleChange).toHaveBeenCalledTimes(2)
	})

	it('masks a controlled reveal while disabled and reports each change', () => {
		const onVisibleChange = vi.fn()

		const { container, rerender } = renderUI(
			<PasswordInput visible onVisibleChange={onVisibleChange} />,
		)

		rerender(<PasswordInput visible disabled onVisibleChange={onVisibleChange} />)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'password')

		expect(onVisibleChange).toHaveBeenCalledExactlyOnceWith(false)

		rerender(<PasswordInput visible onVisibleChange={onVisibleChange} />)

		expect(bySlot(container, 'password-input')).toHaveAttribute('type', 'text')

		expect(onVisibleChange).toHaveBeenLastCalledWith(true)
	})
})
