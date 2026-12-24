import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox, CheckboxField } from '../../components/checkbox'
import { Combobox, ComboboxOption } from '../../components/combobox'
import { CurrencyInput } from '../../components/currency-input'
import { DateInput } from '../../components/date-input'
import { Description, Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import { MaskInput } from '../../components/mask-input'
import { NumberInput } from '../../components/number-input'
import { PasswordInput } from '../../components/password-input'
import { Radio, RadioGroup } from '../../components/radio'
import { Slider } from '../../components/slider'
import { Switch } from '../../components/switch'
import { Textarea } from '../../components/textarea'
import { Form, FormFilters } from '../../modules/form'
import { act, attach, fireEvent, getSlot, renderUI } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

// The server HTML takes edits before React listens. The form reads them after
// the hydration, so no render erases them and a submit holds them.

type NativeField = HTMLInputElement | HTMLTextAreaElement

/** Renders `element` on the server, edits the markup with `edit`, and then hydrates it. */
async function hydrateAfter(element: ReactNode, edit: (fields: NativeField[]) => void) {
	const container = attach(serverMarkup(element))

	const fields = [...container.querySelectorAll<NativeField>('input, textarea')]

	edit(fields)

	const { onRecoverableError } = hydrate(container, element)

	// The edits wait for a microtask after the commit.
	await act(async () => {})

	expect(onRecoverableError).not.toHaveBeenCalled()

	return { container, fields }
}

async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot(container, 'form'))
	})
}

function type(text: string) {
	return ([field]: NativeField[]) => {
		if (field) field.value = text
	}
}

/** Puts a dash after the third digit. */
const dashed = (raw: string) => raw.replace(/-/g, '').replace(/^(\d{3})(?=\d)/, '$1-')

const check =
	(at = 0) =>
	(fields: NativeField[]) => {
		const box = fields[at] as HTMLInputElement

		box.checked = !box.checked
	}

describe('Form: edits before the hydration', () => {
	it.each<[string, ReactNode, unknown, (fields: NativeField[]) => void, unknown]>([
		['Input', <Input key="f" name="f" />, '', type('jane'), 'jane'],
		['an email Input', <Input key="f" name="f" type="email" />, '', type('a@b.co'), 'a@b.co'],
		['a cleared Input', <Input key="f" name="f" />, 'old', type(''), ''],
		['PasswordInput', <PasswordInput key="f" name="f" />, '', type('secret'), 'secret'],
		['Textarea', <Textarea key="f" name="f" />, '', type('a\nb'), 'a\nb'],
		['NumberInput', <NumberInput key="f" name="f" />, undefined, type('12'), 12],
		['CurrencyInput', <CurrencyInput key="f" name="f" />, undefined, type('12.5'), 12.5],
		[
			'DateInput',
			<DateInput key="f" name="f" />,
			undefined,
			type('05/01/2026'),
			new Date(2026, 4, 1),
		],
		['Slider', <Slider key="f" name="f" />, 10, type('40'), 40],
		['a checked Checkbox', <Checkbox key="f" name="f" />, false, check(), true],
		['a cleared Checkbox', <Checkbox key="f" name="f" />, true, check(), false],
		['Switch', <Switch key="f" name="f" />, false, check(), true],
		[
			'RadioGroup',
			<RadioGroup key="f" name="f">
				<Radio value="a" />
				<Radio value="b" />
			</RadioGroup>,
			'a',
			check(1),
			'b',
		],
	])('submits the edit of %s', async (_, control, initial, edit, expected) => {
		const onSubmit = vi.fn()

		const { container } = await hydrateAfter(
			<Form<{ f: unknown }> defaultValues={{ f: initial }} onSubmit={onSubmit}>
				{control}
			</Form>,
			edit,
		)

		await submit(container)

		expect(onSubmit).toHaveBeenCalledOnce()

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ f: expected })
	})

	it('keeps the text in the field after a refused submit', async () => {
		const { container, fields } = await hydrateAfter(
			<Form defaultValues={{ f: '', g: '' }} validate={{ g: () => 'Enter it.' }}>
				<Input name="f" />
				<Input name="g" />
			</Form>,
			type('jane'),
		)

		await submit(container)

		expect(fields[0]?.value).toBe('jane')
	})

	it('keeps the caret of the focused field', async () => {
		const { fields } = await hydrateAfter(
			<Form defaultValues={{ f: '' }}>
				<Input name="f" />
			</Form>,
			([field]) => {
				if (!field) return

				field.focus()

				field.value = 'jane'

				field.setSelectionRange(2, 2)
			},
		)

		expect(fields[0]?.selectionStart).toBe(2)
	})

	it('submits the text of a focused email field', async () => {
		const onSubmit = vi.fn()

		const { container } = await hydrateAfter(
			<Form defaultValues={{ f: '' }} onSubmit={onSubmit}>
				<Input name="f" type="email" />
			</Form>,
			([field]) => {
				if (!field) return

				field.focus()

				field.value = 'a@b.co'
			},
		)

		await submit(container)

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ f: 'a@b.co' })
	})

	it('keeps the caret in text that the control formats', async () => {
		const { fields } = await hydrateAfter(
			<Form defaultValues={{ f: '' }}>
				<MaskInput name="f" mask={dashed} meaningful={(char) => char !== '-'} />
			</Form>,
			([field]) => {
				if (!field) return

				field.focus()

				field.value = '5551234567'

				field.setSelectionRange(5, 5)
			},
		)

		expect(fields[0]?.value).toBe('555-1234567')

		expect(fields[0]?.selectionStart).toBe(6)
	})

	it.each<[string, ReactNode]>([
		['a Label', null],
		['a Description', <Description key="d">Your full name.</Description>],
	])('reads an edit in a Field with %s', async (_, description) => {
		const onSubmit = vi.fn()

		// The label and the description register after the commit, which renders the
		// control again.
		const { container } = await hydrateAfter(
			<Form defaultValues={{ f: '', g: false }} onSubmit={onSubmit}>
				<Field>
					<Label>Name</Label>
					<Input name="f" />
					{description}
				</Field>
				<CheckboxField>
					<Checkbox name="g" />
					<Label>Agree</Label>
				</CheckboxField>
			</Form>,
			(fields) => {
				type('jane')(fields)

				check(1)(fields)
			},
		)

		await submit(container)

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ f: 'jane', g: true })
	})

	it('opens no menu for a Combobox that the reader left', async () => {
		const { fields } = await hydrateAfter(
			<Form defaultValues={{ f: undefined }}>
				<Combobox<string> name="f" displayValue={(value) => value}>
					<ComboboxOption value="France">France</ComboboxOption>
				</Combobox>
			</Form>,
			type('Fra'),
		)

		expect(fields[0]).toBeCollapsed()
	})

	it('passes over a chosen file', async () => {
		const onChange = vi.fn()

		const { container } = await hydrateAfter(
			<Form defaultValues={{ f: '' }}>
				<input type="file" onChange={onChange} />
				<Input name="f" />
			</Form>,
			([file, text]) => {
				// A script can only empty the value of a file input.
				if (file) Object.defineProperty(file, 'value', { value: 'C:\\fakepath\\a.png' })

				if (text) text.value = 'jane'
			},
		)

		await submit(container)

		expect(onChange).not.toHaveBeenCalled()

		expect(getSlot<HTMLInputElement>(container, 'input').value).toBe('jane')
	})

	it('reports no edit for an unchanged field', async () => {
		const onChange = vi.fn()

		await hydrateAfter(
			<Form defaultValues={{ f: 'jane', g: true }}>
				<Input name="f" onChange={onChange} />
				<Checkbox name="g" onChange={onChange} />
			</Form>,
			() => {},
		)

		expect(onChange).not.toHaveBeenCalled()
	})

	it('leaves a form that only the client renders', () => {
		const onChange = vi.fn()

		// The browser trims the value of an email field, so it differs from its default.
		renderUI(
			<Form defaultValues={{ f: ' a@b.co ' }}>
				<Input name="f" type="email" onChange={onChange} />
			</Form>,
		)

		expect(onChange).not.toHaveBeenCalled()
	})
})

it('FormFilters reports an edit before the hydration', async () => {
	const onValueChange = vi.fn()

	await hydrateAfter(
		<FormFilters aria-label="Filters" defaultValue={{}} onValueChange={onValueChange}>
			<Input name="q" />
		</FormFilters>,
		type('oslo'),
	)

	expect(onValueChange).toHaveBeenLastCalledWith({ q: 'oslo' })
})

it('repeats an edit in a FormFilters inside a Form one time', async () => {
	const onChange = vi.fn()

	await hydrateAfter(
		<Form defaultValues={{}}>
			<FormFilters aria-label="Filters" defaultValue={{}}>
				<Checkbox name="open" onChange={onChange} />
				<Input name="q" onChange={onChange} />
			</FormFilters>
		</Form>,
		(fields) => {
			check(0)(fields)

			if (fields[1]) fields[1].value = 'oslo'
		},
	)

	expect(onChange).toHaveBeenCalledTimes(2)
})
