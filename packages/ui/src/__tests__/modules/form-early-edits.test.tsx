import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox } from '../../components/checkbox'
import { CurrencyInput } from '../../components/currency-input'
import { DateInput } from '../../components/date-input'
import { Input } from '../../components/input'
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

type Field = HTMLInputElement | HTMLTextAreaElement

/** Renders `element` on the server, edits the markup with `edit`, and then hydrates it. */
function hydrateAfter(element: ReactNode, edit: (fields: Field[]) => void) {
	const container = attach(serverMarkup(element))

	const fields = [...container.querySelectorAll<Field>('input, textarea')]

	edit(fields)

	const { onRecoverableError } = hydrate(container, element)

	expect(onRecoverableError).not.toHaveBeenCalled()

	return { container, fields }
}

async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot(container, 'form'))
	})
}

function type(text: string) {
	return ([field]: Field[]) => {
		if (field) field.value = text
	}
}

const check =
	(at = 0) =>
	(fields: Field[]) => {
		const box = fields[at] as HTMLInputElement

		box.checked = !box.checked
	}

describe('Form: edits before the hydration', () => {
	it.each<[string, ReactNode, unknown, (fields: Field[]) => void, unknown]>([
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

		const { container } = hydrateAfter(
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
		const { container, fields } = hydrateAfter(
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
		const { fields } = hydrateAfter(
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

		await act(async () => {})

		expect(fields[0]?.selectionStart).toBe(2)
	})

	it('reports no edit for an unchanged field', () => {
		const onChange = vi.fn()

		hydrateAfter(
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

it('FormFilters reports an edit before the hydration', () => {
	const onValueChange = vi.fn()

	hydrateAfter(
		<FormFilters aria-label="Filters" defaultValue={{}} onValueChange={onValueChange}>
			<Input name="q" />
		</FormFilters>,
		type('oslo'),
	)

	expect(onValueChange).toHaveBeenLastCalledWith({ q: 'oslo' })
})
