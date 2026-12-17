import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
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

// Focus mode does not read the frame around the field, so plain text in an
// affix describes the input.
describe('Input affix text', () => {
	it('describes the input by the text of each affix, in the order that they show', () => {
		renderUI(
			<>
				<Input aria-label="Host" prefix="https://" suffix=".example.com" aria-describedby="hint" />
				<p id="hint">Letters only</p>
			</>,
		)

		expect(screen.getByRole('textbox', { name: 'Host' })).toHaveAccessibleDescription(
			'https:// .example.com Letters only',
		)
	})

	it('describes the input by a number affix', () => {
		renderUI(<Input aria-label="Weight" suffix={0} />)

		expect(screen.getByRole('textbox', { name: 'Weight' })).toHaveAccessibleDescription('0')
	})

	it('does not describe the input by an element or an empty affix', () => {
		renderUI(<Input aria-label="Price" prefix={<b>$</b>} suffix="" />)

		expect(screen.getByRole('textbox', { name: 'Price' })).not.toHaveAttribute('aria-describedby')
	})

	it('keeps the affix description beside the clear button', () => {
		renderUI(<Input aria-label="Subdomain" clearable defaultValue="acme" suffix=".example.com" />)

		expect(screen.getByRole('textbox', { name: 'Subdomain' })).toHaveAccessibleDescription(
			'.example.com',
		)
	})

	// WCAG 1.4.3 exempts the text of an inactive component, and axe reads the
	// state from the text.
	it('marks the affix text disabled for AT only while the input is disabled', () => {
		const { rerender } = renderUI(<Input aria-label="Weight" suffix="kg" disabled />)

		expect(screen.getByText('kg')).toHaveAttribute('aria-disabled', 'true')

		rerender(<Input aria-label="Weight" suffix="kg" />)

		expect(screen.getByText('kg')).not.toHaveAttribute('aria-disabled')

		rerender(
			<Control disabled>
				<Input aria-label="Weight" suffix="kg" />
			</Control>,
		)

		expect(screen.getByText('kg')).toHaveAttribute('aria-disabled', 'true')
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

describe('Input onValueChange', () => {
	it('gives the text of each edit after onChange, which cannot stop it', async () => {
		const calls: string[] = []

		const user = setupUser()

		renderUI(
			<Input
				aria-label="Name"
				onChange={(event) => {
					event.preventDefault()

					calls.push(`change ${event.target.value}`)
				}}
				onValueChange={(value) => calls.push(`value ${value}`)}
			/>,
		)

		await user.type(screen.getByRole('textbox', { name: 'Name' }), 'ab')

		expect(calls).toEqual(['change a', 'value a', 'change ab', 'value ab'])
	})

	it('gives an empty string when the clear button clears the input', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		renderUI(<Input clearable defaultValue="abc" aria-label="Name" onValueChange={onValueChange} />)

		await user.click(screen.getByRole('button', { name: 'Clear' }))

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('')
	})

	it('gives the text of a bound input, and the field still takes the edit', async () => {
		const onValueChange = vi.fn()

		const user = setupUser()

		renderUI(
			<Form defaultValues={{ email: '' }}>
				<Input name="email" aria-label="Email" onValueChange={onValueChange} />
			</Form>,
		)

		const input = screen.getByRole('textbox', { name: 'Email' })

		await user.type(input, 'x')

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith('x')

		expect(input).toHaveValue('x')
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
			[
				'the input is disabled',
				() => <Input clearable disabled defaultValue="a" aria-label="Photo" />,
			],
			[
				'the input is read-only',
				() => <Input clearable readOnly defaultValue="a" aria-label="Photo" />,
			],
			['clearable is off', () => <Input defaultValue="a" aria-label="Photo" />],
			[
				'the type takes no placeholder',
				() => <Input clearable type="date" defaultValue="2026-12-09" aria-label="Day" />,
			],
		])('shows no clear button when %s', (_name, ui) => {
			renderUI(ui())

			expect(screen.queryByRole('button')).not.toBeInTheDocument()
		})

		it('empties an uncontrolled input and keeps the focus', async () => {
			const user = setupUser()

			const { container } = renderUI(<Input clearable defaultValue="abc" aria-label="Photo" />)

			await user.click(getSlot(container, 'input'))

			await user.click(screen.getByRole('button', { name: 'Clear' }))

			expect(getSlot(container, 'input')).toHaveValue('')

			expect(getSlot(container, 'input')).toHaveFocus()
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

		it.each([
			['no placeholder', {}],
			['a forwarded undefined placeholder', { placeholder: undefined }],
			['an empty placeholder', { placeholder: '' }],
		])('gives a clearable input with %s a placeholder of one space', (_name, props) => {
			const { container } = renderUI(<Input clearable aria-label="Photo" {...props} />)

			expect(getSlot(container, 'input')).toHaveAttribute('placeholder', ' ')
		})

		it('keeps the placeholder of the caller', () => {
			const { container } = renderUI(<Input clearable placeholder="Find" aria-label="Photo" />)

			expect(getSlot(container, 'input')).toHaveAttribute('placeholder', 'Find')
		})

		it('moves the focus to the input when a controlled value empties while the clear button has it', async () => {
			const user = setupUser()

			const { container, rerender } = renderUI(
				<Input clearable value="abc" onChange={() => {}} aria-label="Search" />,
			)

			await user.click(getSlot(container, 'input'))

			await user.tab()

			expect(screen.getByRole('button', { name: 'Clear' })).toHaveFocus()

			rerender(<Input clearable value="" onChange={() => {}} aria-label="Search" />)

			expect(getSlot(container, 'input')).toHaveFocus()
		})

		it('moves the focus to the input when a script resets the form while the clear button has it', async () => {
			const user = setupUser()

			const { container } = renderUI(
				<form>
					<Input clearable aria-label="Search" />
				</form>,
			)

			const input = getSlot<HTMLInputElement>(container, 'input')

			await user.type(input, 'abc')

			await user.tab()

			expect(screen.getByRole('button', { name: 'Clear' })).toHaveFocus()

			input.form?.reset()

			// The browser reverts the input after the event, and the input reads it
			// on the next frame.
			await act(() => new Promise(requestAnimationFrame))

			expect(input).toHaveFocus()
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
