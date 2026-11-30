import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Control } from '../../components/control'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { Form } from '../../modules/form'
import { HeadlessProvider } from '../../providers/headless'
import { act, bySlot, getSlot, renderUI, screen, setupUser } from '../helpers'

describe('Input', () => {
	it('renders an input with data-slot="input"', () => {
		const { container } = renderUI(<Input />)

		const input = bySlot(container, 'input')

		expect(input).toBeInTheDocument()

		expect(input?.tagName).toBe('INPUT')
	})

	it('sets the type attribute', () => {
		const { container } = renderUI(<Input type="email" />)

		const input = bySlot(container, 'input')

		expect(input).toHaveAttribute('type', 'email')
	})

	it('treats a null/false affix as absent, and renders a 0 affix', () => {
		const { container, rerender } = renderUI(<Input prefix={null} suffix={false} />)

		// No affix means no flex wrapper class and no stray nodes.
		expect(container.querySelector('[data-slot="suffix"]')).toBeNull()

		expect(container.textContent).toBe('')

		const bareFrame = getSlot(container, 'control-frame').className

		rerender(<Input prefix="" suffix="" />)

		// An empty string is absent too: a slot span would show only its padding.
		expect(container.querySelector('[data-slot="prefix"]')).toBeNull()

		expect(container.querySelector('[data-slot="suffix"]')).toBeNull()

		expect(getSlot(container, 'control-frame').className).toBe(bareFrame)

		rerender(<Input suffix={0} />)

		// A 0 affix is real content and renders inside the suffix slot,
		// not as a bare text node leaked through a truthiness guard.
		expect(container.querySelector('[data-slot="suffix"]')?.textContent).toBe('0')
	})

	it('renders prefix and suffix', () => {
		const { container } = renderUI(
			<Input
				prefix={<span data-testid="prefix">$</span>}
				suffix={<span data-testid="suffix">USD</span>}
			/>,
		)

		expect(container.querySelector('[data-testid="prefix"]')).toBeInTheDocument()

		expect(container.querySelector('[data-testid="suffix"]')).toBeInTheDocument()

		// Each affix renders inside its data-slot span; the stamp also gates
		// the input's autofill margin (`affix.autofill`, kumi/control/affix.ts).
		expect(container.querySelector('[data-slot="prefix"]')?.textContent).toBe('$')

		expect(container.querySelector('[data-slot="suffix"]')?.textContent).toBe('USD')
	})
})

describe('Input name', () => {
	it('merges aria-labelledby after the Field label', () => {
		const { container } = renderUI(
			<>
				<span id="topic-hint">Comma separated</span>
				<Field>
					<Label>Topics</Label>
					<Input aria-labelledby="topic-hint" />
				</Field>
			</>,
		)

		const input = getSlot(container, 'input')

		const labelId = getSlot(container, 'label').getAttribute('id')

		expect(input).toHaveAttribute('aria-labelledby', `${labelId} topic-hint`)

		expect(input).toHaveAccessibleName('Topics Comma separated')
	})

	it('leaves the Field label to name the input through its for without aria-labelledby', () => {
		const { container } = renderUI(
			<Field>
				<Label>Topics</Label>
				<Input />
			</Field>,
		)

		const input = getSlot(container, 'input')

		expect(input).not.toHaveAttribute('aria-labelledby')

		expect(input).toHaveAccessibleName('Topics')
	})

	it('keeps a bare aria-labelledby outside a Field', () => {
		const { container } = renderUI(
			<>
				<span id="topic-name">Topics</span>
				<Input aria-labelledby="topic-name" />
			</>,
		)

		expect(getSlot(container, 'input')).toHaveAttribute('aria-labelledby', 'topic-name')
	})
})

describe('Input spread order (§3.9)', () => {
	it('keeps the resolved aria-invalid over a stray prop', () => {
		const { container } = renderUI(
			<Control severity="error">
				<Input aria-invalid={false} />
			</Control>,
		)

		expect(bySlot(container, 'input')).toHaveAttribute('aria-invalid', 'true')
	})

	it('lets a wrapper set its own data-slot', () => {
		const { container } = renderUI(<Input data-slot="combobox-input" />)

		expect(bySlot(container, 'combobox-input')?.tagName).toBe('INPUT')

		expect(bySlot(container, 'input')).toBeNull()
	})
})

describe('Input defaultValue under a binding (§7.2)', () => {
	it('drops defaultValue from a bound input', () => {
		// React warns of an input with both a value and a defaultValue, and the
		// console guard fails the test on that warning.
		const { container } = renderUI(
			<Form defaultValues={{ email: '' }}>
				<Input name="email" defaultValue="me@example.com" />
			</Form>,
		)

		const input = getSlot<HTMLInputElement>(container, 'input')

		expect(input.value).toBe('')

		expect(input.defaultValue).not.toBe('me@example.com')
	})

	it('keeps defaultValue on an unbound input', () => {
		const { container } = renderUI(<Input defaultValue="seed" />)

		const input = getSlot<HTMLInputElement>(container, 'input')

		expect(input.value).toBe('seed')

		expect(input.defaultValue).toBe('seed')
	})

	describe('clearable', () => {
		it.each([
			['the input is empty', () => <Input clearable aria-label="Photo" />],
			[
				'the input is disabled',
				() => <Input clearable disabled defaultValue="a" aria-label="Photo" />,
			],
			[
				'the input is read-only',
				() => <Input clearable readOnly defaultValue="a" aria-label="Photo" />,
			],
			['clearable is off', () => <Input defaultValue="a" aria-label="Photo" />],
		])('shows no clear button when %s', (_name, ui) => {
			renderUI(ui())

			expect(screen.queryByRole('button')).not.toBeInTheDocument()
		})

		it('empties an uncontrolled input, keeps the focus, and hides the button', async () => {
			const user = setupUser()

			const { container } = renderUI(<Input clearable defaultValue="abc" aria-label="Photo" />)

			await user.click(getSlot(container, 'input'))

			await user.click(screen.getByRole('button', { name: 'Clear' }))

			expect(getSlot(container, 'input')).toHaveValue('')

			expect(getSlot(container, 'input')).toHaveFocus()

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()

			await user.type(getSlot(container, 'input'), 'x')

			expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
		})

		it('names the clear button with the label option', () => {
			renderUI(<Input clearable={{ label: 'Clear photo' }} defaultValue="a" aria-label="Photo" />)

			expect(screen.getByRole('button', { name: 'Clear photo' })).toBeInTheDocument()
		})

		it('clears a controlled input through onChange', async () => {
			function Controlled() {
				const [value, setValue] = useState('abc')

				return (
					<Input
						clearable
						value={value}
						onChange={(event) => setValue(event.target.value)}
						aria-label="Photo"
					/>
				)
			}

			const user = setupUser()

			const { container } = renderUI(<Controlled />)

			await user.click(screen.getByRole('button', { name: 'Clear' }))

			expect(getSlot(container, 'input')).toHaveValue('')

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
		})

		it('hides the clear button when a native form reset empties the input', async () => {
			const user = setupUser()

			const { container } = renderUI(
				<form>
					<Input clearable aria-label="Photo" />
					<button type="reset">Reset</button>
				</form>,
			)

			await user.type(getSlot(container, 'input'), 'abc')

			expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()

			await user.click(screen.getByRole('button', { name: 'Reset' }))

			// The browser reverts the input after the event, and the input reads it
			// on the next frame.
			await act(() => new Promise(requestAnimationFrame))

			expect(getSlot(container, 'input')).toHaveValue('')

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
		})

		it('shows the clear button again when a native form reset restores defaultValue', async () => {
			const user = setupUser()

			const { container } = renderUI(
				<form>
					<Input clearable defaultValue="seed" aria-label="Photo" />
					<button type="reset">Reset</button>
				</form>,
			)

			await user.click(screen.getByRole('button', { name: 'Clear' }))

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()

			await user.click(screen.getByRole('button', { name: 'Reset' }))

			await act(() => new Promise(requestAnimationFrame))

			expect(getSlot(container, 'input')).toHaveValue('seed')

			expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
		})

		it('shows the clear button over text typed while clearable was off', async () => {
			const user = setupUser()

			const { container, rerender } = renderUI(<Input clearable={false} aria-label="Photo" />)

			await user.type(getSlot(container, 'input'), 'abc')

			rerender(<Input clearable aria-label="Photo" />)

			expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
		})

		it('shows no clear button after a form reset that ran while clearable was off', async () => {
			const user = setupUser()

			const form = (clearable: boolean) => (
				<form>
					<Input clearable={clearable} aria-label="Photo" />
					<button type="reset">Reset</button>
				</form>
			)

			const { container, rerender } = renderUI(form(false))

			await user.type(getSlot(container, 'input'), 'abc')

			await user.click(screen.getByRole('button', { name: 'Reset' }))

			await act(() => new Promise(requestAnimationFrame))

			rerender(form(true))

			expect(getSlot(container, 'input')).toHaveValue('')

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
		})

		it('moves the focus to the input when the focused clear button goes away', async () => {
			const user = setupUser()

			const { container, rerender } = renderUI(
				<Input clearable defaultValue="abc" aria-label="Search" />,
			)

			await user.click(getSlot(container, 'input'))

			await user.tab()

			const button = screen.getByRole('button', { name: 'Clear' })

			expect(button).toHaveFocus()

			// A render that keeps the button keeps the focus on it.
			rerender(<Input clearable defaultValue="abc" aria-label="Search" placeholder="Find" />)

			expect(button).toHaveFocus()

			rerender(<Input clearable={false} defaultValue="abc" aria-label="Search" />)

			expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()

			expect(getSlot(container, 'input')).toHaveFocus()
		})

		it('puts the clear button before the suffix', () => {
			const { container } = renderUI(
				<Input clearable defaultValue="acme" suffix=".example.com" aria-label="Subdomain" />,
			)

			const suffix = getSlot(container, 'suffix')

			expect(suffix.firstElementChild?.tagName).toBe('BUTTON')

			expect(suffix.textContent).toBe('.example.com')
		})
	})
})

describe('Input under headless context', () => {
	it('renders the input and its affixes bare, with no frame and no classes', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<Input className="custom" prefix={<b>$</b>} defaultValue="1" clearable />
			</HeadlessProvider>,
		)

		const input = getSlot(container, 'input')

		expect(input.className).toBe('custom')

		expect(bySlot(container, 'control-frame')).not.toBeInTheDocument()

		expect(bySlot(container, 'prefix')).not.toBeInTheDocument()

		expect(screen.getByText('$').parentElement).toBe(container)

		expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument()
	})
})
