import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import { Field, Label } from '../../components/fieldset'
import { Select, SelectOption } from '../../components/select'
import { bySlot, fireEvent, renderUI, screen } from '../helpers'

describe('Select', () => {
	it('renders a combobox trigger button', () => {
		const { container } = renderUI(
			<Select>
				<div>Option</div>
			</Select>,
		)

		const button = bySlot(container, 'listbox-button')

		expect(button).toBeInTheDocument()

		expect(button).toHaveRole('combobox')
	})

	it('names the trigger from the Field label, then aria-labelledby', () => {
		const { container } = renderUI(
			<>
				<span id="hint">Seasonal</span>
				<Field>
					<Label>Fruit</Label>
					<Select aria-labelledby="hint">
						<div>Option</div>
					</Select>
				</Field>
			</>,
		)

		expect(bySlot(container, 'listbox-button')).toHaveAccessibleName('Fruit Seasonal')
	})

	it('shows placeholder text by default', () => {
		const { container } = renderUI(
			<Select placeholder="Pick one">
				<div>Option</div>
			</Select>,
		)

		expect(container.textContent).toContain('Pick one')
	})

	// APG select-only combobox: ArrowDown and ArrowUp open the closed list, as
	// they do on Combobox.
	it.each(['ArrowDown', 'ArrowUp'])('opens the menu on %s from the closed trigger', (key) => {
		renderUI(
			<Select aria-label="Fruit">
				<SelectOption value="apple">Apple</SelectOption>
			</Select>,
		)

		const trigger = screen.getByRole('combobox', { name: 'Fruit' })

		const event = fireEvent.keyDown(trigger, { key })

		expect(trigger).toBeExpanded()

		// The key opens the menu and does not scroll the page.
		expect(event).toBe(false)
	})

	it('does not open the menu on ArrowDown while read-only', () => {
		renderUI(
			<Select aria-label="Fruit" readOnly>
				<SelectOption value="apple">Apple</SelectOption>
			</Select>,
		)

		const trigger = screen.getByRole('combobox', { name: 'Fruit' })

		fireEvent.keyDown(trigger, { key: 'ArrowDown' })

		expect(trigger).toBeCollapsed()
	})
})

describe('Select ref', () => {
	it('gives the ref the trigger button', () => {
		const ref = createRef<HTMLButtonElement>()

		renderUI(
			<Select ref={ref} aria-label="Page">
				<SelectOption value="a">A</SelectOption>
			</Select>,
		)

		expect(ref.current).toBe(screen.getByRole('combobox', { name: 'Page' }))

		expect(ref.current).toBeInstanceOf(HTMLButtonElement)
	})
})
