import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Combobox, ComboboxOption } from '../../components/combobox'
import { Fieldset } from '../../components/fieldset'
import { Form, FormFilters, FormSubmit } from '../../modules/form'
import { deferred, getSlot, renderUI } from '../helpers'

/** A bound Combobox: its input carries its own `aria-readonly` in a locked scope. */
const fruit = (
	<Combobox aria-label="Fruit" displayValue={(value: string) => value}>
		<ComboboxOption value="apple">Apple</ComboboxOption>
	</Combobox>
)

/**
 * A submit locks the native fields of its form, which read no lock scope. The
 * guard reads native events that jsdom does not dispatch, such as
 * `beforeinput` and the change of a radio from an arrow key. So this file runs
 * in the real browser.
 */
describe('Form native lock (real browser)', () => {
	function renderNative(onSubmit: () => Promise<void>) {
		const onTextChange = vi.fn()

		const onBoxChange = vi.fn()

		const onSelectChange = vi.fn()

		const view = renderUI(
			<Form defaultValues={{}} onSubmit={onSubmit}>
				<input aria-label="Text" defaultValue="Ada" onChange={onTextChange} />
				<textarea aria-label="Notes" defaultValue="Hi" />
				<label>
					<input type="checkbox" aria-label="Terms" onChange={onBoxChange} />
					Terms
				</label>
				<input type="radio" name="plan" value="free" aria-label="Free" defaultChecked />
				<input type="radio" name="plan" value="pro" aria-label="Pro" />
				<select aria-label="Size" defaultValue="s" onChange={onSelectChange}>
					<option value="s">Small</option>
					<option value="m">Medium</option>
				</select>
				<input type="range" aria-label="Volume" defaultValue="5" min="0" max="10" />
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		const field = <E extends HTMLElement>(name: string) =>
			view.container.querySelector<E>(`[aria-label="${name}"]`) as E

		const button = getSlot<HTMLButtonElement>(view.container, 'form-submit')

		return { field, button, onTextChange, onBoxChange, onSelectChange }
	}

	async function startSubmit(button: HTMLButtonElement) {
		button.click()

		await expect.poll(() => button.getAttribute('aria-busy')).toBe('true')
	}

	it('refuses a keystroke and a deletion in a bare text field, and keeps the focus', async () => {
		const pending = deferred()

		const { field, button, onTextChange } = renderNative(() => pending.promise)

		const text = field<HTMLInputElement>('Text')

		const notes = field<HTMLTextAreaElement>('Notes')

		await startSubmit(button)

		text.focus()

		await userEvent.keyboard('x{Backspace}{Backspace}')

		expect(text.value).toBe('Ada')

		expect(onTextChange).not.toHaveBeenCalled()

		expect(document.activeElement).toBe(text)

		expect(text.disabled).toBe(false)

		notes.focus()

		await userEvent.keyboard('there')

		expect(notes.value).toBe('Hi')

		pending.resolve()

		await expect.poll(() => button.getAttribute('aria-busy')).toBeNull()

		text.focus()

		await userEvent.keyboard('x')

		expect(text.value).toBe('Adax')

		expect(onTextChange).toHaveBeenCalledOnce()
	})

	it('refuses the toggle of a bare check box from its label and from the keyboard', async () => {
		const pending = deferred()

		const { field, button, onBoxChange } = renderNative(() => pending.promise)

		const box = field<HTMLInputElement>('Terms')

		await startSubmit(button)

		;(box.closest('label') as HTMLLabelElement).click()

		box.focus()

		await userEvent.keyboard(' ')

		expect(box.checked).toBe(false)

		expect(onBoxChange).not.toHaveBeenCalled()

		pending.resolve()

		await expect.poll(() => button.getAttribute('aria-busy')).toBeNull()

		await userEvent.keyboard(' ')

		expect(box.checked).toBe(true)

		expect(onBoxChange).toHaveBeenCalledOnce()
	})

	it('keeps the checked radio of a bare group against a click and an arrow key', async () => {
		const pending = deferred()

		const { field, button } = renderNative(() => pending.promise)

		const free = field<HTMLInputElement>('Free')

		const pro = field<HTMLInputElement>('Pro')

		await startSubmit(button)

		pro.click()

		free.focus()

		await userEvent.keyboard('{ArrowDown}')

		expect(free.checked).toBe(true)

		expect(pro.checked).toBe(false)

		pending.resolve()

		await expect.poll(() => button.getAttribute('aria-busy')).toBeNull()

		pro.click()

		expect(pro.checked).toBe(true)
	})

	it('puts back the value of a bare select and a bare range', async () => {
		const pending = deferred()

		const { field, button, onSelectChange } = renderNative(() => pending.promise)

		const size = field<HTMLSelectElement>('Size')

		const volume = field<HTMLInputElement>('Volume')

		await startSubmit(button)

		await userEvent.selectOptions(size, 'm')

		volume.focus()

		await userEvent.keyboard('{ArrowRight}')

		expect(size.value).toBe('s')

		expect(onSelectChange).not.toHaveBeenCalled()

		expect(volume.value).toBe('5')

		pending.resolve()

		await expect.poll(() => button.getAttribute('aria-busy')).toBeNull()

		await userEvent.selectOptions(size, 'm')

		expect(size.value).toBe('m')

		expect(onSelectChange).toHaveBeenCalledOnce()
	})

	it('leaves no read-only mark on a Combobox after the submit ends', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{}} onSubmit={() => pending.promise}>
				{fruit}
				<input aria-label="Text" />
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'form-submit')

		const input = container.querySelector('[role="combobox"]')

		const text = container.querySelector('[aria-label="Text"]')

		await startSubmit(button)

		expect(input).toHaveAttribute('aria-readonly', 'true')

		expect(text).toHaveAttribute('aria-readonly', 'true')

		pending.resolve()

		await expect.poll(() => button.getAttribute('aria-busy')).toBeNull()

		expect(input).not.toHaveAttribute('aria-readonly', 'true')

		expect(text).not.toHaveAttribute('aria-readonly')
	})

	it('leaves a bare field of a filter bar inside the form live', async () => {
		const pending = deferred()

		const { container } = renderUI(
			<Form defaultValues={{}} onSubmit={() => pending.promise}>
				<FormFilters aria-label="Filters">
					<input aria-label="Search" />
				</FormFilters>
				<FormSubmit>Save</FormSubmit>
			</Form>,
		)

		const button = getSlot<HTMLButtonElement>(container, 'form-submit')

		const search = container.querySelector<HTMLInputElement>('[aria-label="Search"]')

		await startSubmit(button)

		search?.focus()

		await userEvent.keyboard('ok')

		expect(search?.value).toBe('ok')

		pending.resolve()
	})
})

/**
 * A read-only `Fieldset` locks its scope with no submit, so it locks the native
 * fields that it holds too, inside a form or outside one.
 */
describe('Fieldset native lock (real browser)', () => {
	const field = <E extends HTMLElement>(container: HTMLElement, name: string) =>
		container.querySelector<E>(`[aria-label="${name}"]`) as E

	it('refuses an edit of each kind of bare field outside a form', async () => {
		const onTextChange = vi.fn()

		const onBoxChange = vi.fn()

		const onSelectChange = vi.fn()

		const { container } = renderUI(
			<Fieldset readOnly>
				<input aria-label="Text" defaultValue="Ada" onChange={onTextChange} />
				<input type="checkbox" aria-label="Terms" onChange={onBoxChange} />
				<select aria-label="Size" defaultValue="s" onChange={onSelectChange}>
					<option value="s">Small</option>
					<option value="m">Medium</option>
				</select>
			</Fieldset>,
		)

		const text = field<HTMLInputElement>(container, 'Text')

		expect(text.getAttribute('aria-readonly')).toBe('true')

		text.focus()

		await userEvent.keyboard('x{Backspace}')

		expect(text.value).toBe('Ada')

		expect(document.activeElement).toBe(text)

		field<HTMLInputElement>(container, 'Terms').click()

		await userEvent.selectOptions(field<HTMLSelectElement>(container, 'Size'), 'm')

		expect(field<HTMLInputElement>(container, 'Terms').checked).toBe(false)

		expect(field<HTMLSelectElement>(container, 'Size').value).toBe('s')

		expect(onTextChange).not.toHaveBeenCalled()

		expect(onBoxChange).not.toHaveBeenCalled()

		expect(onSelectChange).not.toHaveBeenCalled()
	})

	it('refuses an edit of a bare field inside a form that does not submit', async () => {
		const { container } = renderUI(
			<Form defaultValues={{}}>
				<Fieldset readOnly>
					<textarea aria-label="Notes" defaultValue="Hi" />
				</Fieldset>
			</Form>,
		)

		const notes = field<HTMLTextAreaElement>(container, 'Notes')

		notes.focus()

		await userEvent.keyboard('there')

		expect(notes.value).toBe('Hi')
	})

	it('leaves the marks of the app when the read-only state ends', () => {
		const tree = (readOnly: boolean) => (
			<Fieldset readOnly={readOnly}>
				{fruit}
				<input aria-label="Own" aria-readonly="true" />
				<input aria-label="Off" aria-readonly="false" />
			</Fieldset>
		)

		const { container, rerender } = renderUI(tree(true))

		const input = container.querySelector('[role="combobox"]')

		expect(input).toHaveAttribute('aria-readonly', 'true')

		expect(field(container, 'Off')).toHaveAttribute('aria-readonly', 'true')

		rerender(tree(false))

		expect(input).not.toHaveAttribute('aria-readonly', 'true')

		expect(field(container, 'Own')).toHaveAttribute('aria-readonly', 'true')

		expect(field(container, 'Off')).toHaveAttribute('aria-readonly', 'false')
	})

	it('locks a bare field that mounts while the scope is locked', async () => {
		function Late() {
			const [shown, setShown] = useState(false)

			return (
				<Fieldset readOnly>
					<button type="button" onClick={() => setShown(true)}>
						Show
					</button>
					{shown && <input aria-label="Late" defaultValue="a" />}
				</Fieldset>
			)
		}

		const { container } = renderUI(<Late />)

		container.querySelector('button')?.click()

		await expect.poll(() => field(container, 'Late')).not.toBeNull()

		const late = field<HTMLInputElement>(container, 'Late')

		late.focus()

		await userEvent.keyboard('b')

		expect(late.value).toBe('a')
	})

	it('puts back the value that the app wrote last, not the value at the lock', async () => {
		function Live() {
			const [size, setSize] = useState('s')

			return (
				<Fieldset readOnly>
					<button type="button" onClick={() => setSize('m')}>
						Refresh
					</button>
					<select aria-label="Size" value={size} onChange={(event) => setSize(event.target.value)}>
						<option value="s">Small</option>
						<option value="m">Medium</option>
						<option value="l">Large</option>
					</select>
				</Fieldset>
			)
		}

		const { container } = renderUI(<Live />)

		const size = field<HTMLSelectElement>(container, 'Size')

		container.querySelector('button')?.click()

		await expect.poll(() => size.value).toBe('m')

		// An arrow key on a closed select picks the next option in Chromium.
		size.focus()

		await userEvent.keyboard('{ArrowDown}')

		expect(size.value).toBe('m')
	})

	it('unlocks the bare fields when the Fieldset stops being read-only', async () => {
		function Toggle() {
			const [readOnly, setReadOnly] = useState(true)

			return (
				<Fieldset readOnly={readOnly}>
					<button type="button" onClick={() => setReadOnly(false)}>
						Edit
					</button>
					<input aria-label="Text" defaultValue="Ada" />
				</Fieldset>
			)
		}

		const { container } = renderUI(<Toggle />)

		const text = field<HTMLInputElement>(container, 'Text')

		container.querySelector('button')?.click()

		await expect.poll(() => text.hasAttribute('aria-readonly')).toBe(false)

		text.focus()

		await userEvent.keyboard('x')

		expect(text.value).toBe('Adax')
	})

	it('keeps a bare field of a nested scope locked, as the lock of the scope does', async () => {
		const { container } = renderUI(
			<Fieldset readOnly>
				<Fieldset readOnly={false}>
					<input aria-label="Inner" defaultValue="a" />
				</Fieldset>
				<FormFilters aria-label="Filters">
					<input aria-label="Search" defaultValue="q" />
				</FormFilters>
			</Fieldset>,
		)

		for (const name of ['Inner', 'Search']) {
			const input = field<HTMLInputElement>(container, name)

			input.focus()

			await userEvent.keyboard('z')

			expect(input.value).not.toContain('z')
		}
	})
})
