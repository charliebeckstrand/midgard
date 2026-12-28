import type { ReactNode } from 'react'
import { Activity } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox, CheckboxGroup } from '../../components/checkbox'
import { Combobox } from '../../components/combobox'
import { Control } from '../../components/control'
import { DateInput } from '../../components/date-input'
import { DatePicker } from '../../components/date-picker'
import { Field, Message } from '../../components/fieldset'
import { FileUploadGrid, FileUploadInput } from '../../components/file-upload'
import { Input } from '../../components/input'
import { Listbox } from '../../components/listbox'
import { NumberInput } from '../../components/number-input'
import { Radio, RadioGroup } from '../../components/radio'
import { Rating } from '../../components/rating'
import { Switch, SwitchChoice } from '../../components/switch'
import { TagInput } from '../../components/tag-input'
import { Textarea } from '../../components/textarea'
import type { FormProps } from '../../modules/form'
import { Form, FormFilters, useFormActions, useFormList, useFormValue } from '../../modules/form'
import { rowFields, validatedFields } from '../../modules/form/engine/form-validate'
import type { Validators } from '../../modules/form/engine/types'
import { Wysiwyg } from '../../modules/wysiwyg'
import { createFormFieldTargets } from '../../primitives/form/form-field-targets'
import { act, fireEvent, getSlot, renderUI, screen } from '../helpers'

const ISSUE = 'Fill in this field.'

async function submit(container: HTMLElement) {
	await act(async () => {
		fireEvent.submit(getSlot(container, 'form'))
	})
}

type Values = { f?: unknown; other?: unknown }

/** Submits a form with `control` for the field `f`, and gives the issues of the refused submit. */
async function submitWith(control: ReactNode, value: unknown, props?: Partial<FormProps<Values>>) {
	const onSubmit = vi.fn()

	const onInvalidSubmit = vi.fn()

	const { container } = renderUI(
		<Form<Values>
			defaultValues={{ f: value }}
			onSubmit={onSubmit}
			onInvalidSubmit={onInvalidSubmit}
			{...props}
		>
			{control}
		</Form>,
	)

	await submit(container)

	expect(onSubmit).toHaveBeenCalledTimes(onInvalidSubmit.mock.calls.length === 0 ? 1 : 0)

	return onInvalidSubmit.mock.calls[0]?.[0]
}

const label = { 'aria-label': 'Field' }

const choices = [
	{ value: 'yes', label: 'Yes' },
	{ value: 'no', label: 'No' },
] as const

const files = [new File(['a'], 'a.txt')]

const day = new Date(2026, 4, 1)

describe('a required field', () => {
	it.each<[string, ReactNode, unknown, unknown]>([
		['Input', <Input key="f" name="f" required {...label} />, '', 'Ada'],
		['Input with blank text', <Input key="f" name="f" required {...label} />, '  ', ' a '],
		['Textarea', <Textarea key="f" name="f" required {...label} />, '', 'Ada'],
		['NumberInput', <NumberInput key="f" name="f" required {...label} />, undefined, 0],
		['NumberInput with null', <NumberInput key="f" name="f" required {...label} />, null, 1],
		['DateInput', <DateInput key="f" name="f" required {...label} />, undefined, day],
		['DatePicker', <DatePicker key="f" name="f" required {...label} />, undefined, day],
		[
			'Listbox',
			<Listbox key="f" name="f" required {...label}>
				{null}
			</Listbox>,
			undefined,
			false,
		],
		[
			'Combobox',
			<Combobox key="f" name="f" required {...label}>
				{null}
			</Combobox>,
			undefined,
			'a',
		],
		['Wysiwyg', <Wysiwyg key="f" name="f" required {...label} />, '', 'Ada'],
		['TagInput', <TagInput key="f" name="f" required {...label} />, [], ['a']],
		['FileUploadInput', <FileUploadInput key="f" name="f" required {...label} />, [], files],
		[
			'FileUploadGrid',
			<FileUploadGrid key="f" name="f" required {...label} />,
			[],
			[{ key: 'a', url: 'https://photos.test/a.png' }],
		],
		['Rating', <Rating key="f" name="f" required {...label} />, 0, 1],
		['Checkbox', <Checkbox key="f" name="f" required {...label} />, false, true],
		['Switch', <Switch key="f" name="f" required {...label} />, false, true],
		[
			'SwitchChoice',
			<SwitchChoice key="f" name="f" required options={choices} {...label} />,
			undefined,
			'no',
		],
		[
			'RadioGroup in a required Control',
			<Control key="f" required>
				<RadioGroup name="f" {...label}>
					<Radio value="no" aria-label="No" />
				</RadioGroup>
			</Control>,
			undefined,
			'no',
		],
	])('refuses an empty %s, and takes an answer', async (_, control, empty, answer) => {
		expect(await submitWith(control, empty)).toEqual({ f: [ISSUE] })

		expect(await submitWith(control, answer)).toBeUndefined()
	})

	it.each<[string, ReactNode]>([
		['Input', <Input key="f" name="f" required disabled {...label} />],
		['Checkbox', <Checkbox key="f" name="f" required disabled {...label} />],
		['Switch', <Switch key="f" name="f" required disabled {...label} />],
		['DatePicker', <DatePicker key="f" name="f" required disabled {...label} />],
		['TagInput', <TagInput key="f" name="f" required disabled {...label} />],
		['FileUploadInput', <FileUploadInput key="f" name="f" required disabled {...label} />],
		['Rating', <Rating key="f" name="f" required disabled {...label} />],
		['Wysiwyg', <Wysiwyg key="f" name="f" required disabled {...label} />],
		[
			'SwitchChoice',
			<SwitchChoice key="f" name="f" required disabled options={choices} {...label} />,
		],
		[
			'Listbox',
			<Listbox key="f" name="f" required disabled {...label}>
				{null}
			</Listbox>,
		],
		[
			'Combobox',
			<Combobox key="f" name="f" required disabled {...label}>
				{null}
			</Combobox>,
		],
		[
			'RadioGroup',
			<Control key="f" required disabled>
				<RadioGroup name="f" {...label}>
					<Radio value="no" aria-label="No" />
				</RadioGroup>
			</Control>,
		],
	])('takes an empty %s that is disabled', async (_, control) => {
		expect(await submitWith(control, undefined)).toBeUndefined()
	})

	it('does not check a CheckboxGroup in a required Control', async () => {
		const group = (
			<Control required>
				<CheckboxGroup name="f" {...label}>
					<Checkbox value="a" aria-label="A" />
				</CheckboxGroup>
			</Control>
		)

		expect(await submitWith(group, [])).toBeUndefined()
	})

	it('refuses a field that has no key in the values, and shows its issue', async () => {
		renderUI(
			<Form<Values> validateOn="touched" defaultValues={{}}>
				<Input name="f" required {...label} />
				<Message name="f" />
			</Form>,
		)

		await submit(document.body)

		expect(screen.getByText(ISSUE)).toBeVisible()

		expect(screen.getByRole('textbox')).toHaveFocus()

		fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } })

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('runs the rule and the check of the field only for an answer', async () => {
		const rule = vi.fn((value: unknown) => (value === 'ab' ? undefined : 'Too short'))

		const ask = vi.fn(async () => 'Taken')

		const props = { validate: { f: rule }, checks: { f: { ask } } }

		expect(await submitWith(<Input name="f" required {...label} />, '', props)).toEqual({
			f: [ISSUE],
		})

		expect(rule).not.toHaveBeenCalled()

		expect(ask).not.toHaveBeenCalled()

		expect(await submitWith(<Input name="f" required {...label} />, 'a', props)).toEqual({
			f: ['Too short'],
		})

		expect(await submitWith(<Input name="f" required {...label} />, 'ab', props)).toEqual({
			f: ['Taken'],
		})
	})

	it('shows the issue on blur, and drops it with an answer', () => {
		renderUI(
			<Form<Values> validateOn="touched" defaultValues={{ f: '' }}>
				<Field>
					<Input name="f" required {...label} />
					<Message name="f" />
				</Field>
			</Form>,
		)

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()

		fireEvent.blur(screen.getByRole('textbox'))

		expect(screen.getByText(ISSUE)).toBeVisible()

		fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } })

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('waits for the submit with validateOn="submit"', async () => {
		renderUI(
			<Form<Values> defaultValues={{ f: '' }} validateOn="submit">
				<Input name="f" required {...label} />
				<Message name="f" />
			</Form>,
		)

		fireEvent.blur(screen.getByRole('textbox'))

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()

		await submit(document.body)

		expect(screen.getByText(ISSUE)).toBeVisible()
	})
})

/** The field `f`, required while `other` is on. */
function Conditional({ shown = true }: { shown?: boolean }) {
	const { value: on, setValue } = useFormValue<boolean>('other')

	return (
		<>
			{shown && <Input name="f" required={on} {...label} />}
			<Message name="f" />
			<button type="button" onClick={() => setValue(!on)}>
				Toggle
			</button>
		</>
	)
}

describe('a field whose required state changes', () => {
	const toggle = async () => {
		await act(async () => {
			fireEvent.click(screen.getByText('Toggle'))
		})
	}

	const conditional = (props?: Partial<FormProps<Values>>, shown?: boolean) => (
		<Form<Values> validateOn="touched" defaultValues={{ f: '', other: true }} {...props}>
			<Conditional shown={shown} />
		</Form>
	)

	it('drops the issue, and shows it again', async () => {
		renderUI(conditional())

		await submit(document.body)

		expect(screen.getByText(ISSUE)).toBeVisible()

		await toggle()

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()

		await toggle()

		expect(screen.getByText(ISSUE)).toBeVisible()
	})

	it('shows no issue on a field that the reader has not used', async () => {
		renderUI(conditional({ defaultValues: { f: '', other: false } }))

		await toggle()

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('checks again a field that has a result with validateOn="change"', async () => {
		renderUI(conditional({ validateOn: 'change' }))

		fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } })

		fireEvent.change(screen.getByRole('textbox'), { target: { value: '' } })

		expect(screen.getByText(ISSUE)).toBeVisible()

		await toggle()

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('keeps an issue of the server', async () => {
		renderUI(conditional({ onSubmit: () => ({ fieldErrors: { f: 'Taken' } }) }))

		fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a' } })

		await submit(document.body)

		expect(screen.getByText('Taken')).toBeVisible()

		await toggle()

		expect(screen.getByText('Taken')).toBeVisible()
	})

	it('keeps the issue until the next submit with validateOn="submit"', async () => {
		renderUI(conditional({ validateOn: 'submit' }))

		await submit(document.body)

		await toggle()

		expect(screen.getByText(ISSUE)).toBeVisible()

		await submit(document.body)

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('is not required when its control leaves the page', async () => {
		const onSubmit = vi.fn()

		const { rerender } = renderUI(conditional({ onSubmit }))

		await submit(document.body)

		expect(onSubmit).not.toHaveBeenCalled()

		await act(async () => rerender(conditional({ onSubmit }, false)))

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()

		await submit(document.body)

		expect(onSubmit).toHaveBeenCalledOnce()
	})
})

it('stays required while an Activity hides it', async () => {
	const onSubmit = vi.fn()

	const panel = (mode: 'visible' | 'hidden') => (
		<Form<Values> defaultValues={{ f: '' }} onSubmit={onSubmit}>
			<Activity mode={mode}>
				<Input name="f" required {...label} />
			</Activity>
		</Form>
	)

	const { container, rerender } = renderUI(panel('visible'))

	await act(async () => rerender(panel('hidden')))

	await submit(container)

	expect(onSubmit).not.toHaveBeenCalled()
})

it('leaves the required fields of a filter bar out of the form', async () => {
	const bar = (
		<FormFilters defaultValue={{ f: '' }} aria-label="Filters">
			<Input name="f" required {...label} />
		</FormFilters>
	)

	expect(await submitWith(bar, '')).toBeUndefined()
})

type Row = { code?: string }

function Rows() {
	const { rows, append, remove } = useFormList<Row>('rows')

	const actions = useFormActions()

	return (
		<>
			{rows.map((row) => (
				<div key={row.key}>
					<Input name={row.name('code')} required aria-label={`Code ${row.index}`} />
					<Message name={row.name('code')} />
					<button type="button" onClick={() => remove(row.index)}>
						Remove {row.index}
					</button>
				</div>
			))}
			<button type="button" onClick={() => append({})}>
				Add
			</button>
			<button type="button" onClick={() => actions?.setTouched('rows')}>
				Check
			</button>
		</>
	)
}

describe('a required field of a row', () => {
	const rows = (
		onInvalidSubmit: () => void,
		onSubmit: () => void,
		validate?: Validators<{ rows: Row[] }>,
	) => (
		<Form<{ rows: Row[] }>
			validateOn="touched"
			defaultValues={{ rows: [{ code: 'a' }, {}, { code: 'b' }] }}
			validate={validate}
			onInvalidSubmit={onInvalidSubmit}
			onSubmit={onSubmit}
		>
			<Rows />
		</Form>
	)

	it('refuses each empty row, and not a removed one', async () => {
		const onInvalidSubmit = vi.fn()

		const onSubmit = vi.fn()

		renderUI(rows(onInvalidSubmit, onSubmit))

		await submit(document.body)

		expect(onInvalidSubmit).toHaveBeenCalledExactlyOnceWith({ 'rows.1.code': [ISSUE] }, null)

		expect(screen.getByText(ISSUE)).toBeVisible()

		await act(async () => {
			fireEvent.click(screen.getByText('Remove 1'))
		})

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()

		await submit(document.body)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('shows no issue on a row that the reader adds', async () => {
		renderUI(rows(vi.fn(), vi.fn()))

		await act(async () => {
			fireEvent.click(screen.getByText('Add'))
		})

		expect(screen.getAllByRole('textbox')).toHaveLength(4)

		expect(screen.queryByText(ISSUE)).not.toBeInTheDocument()
	})

	it('shows the issue of each empty row when the list is marked touched', async () => {
		renderUI(rows(vi.fn(), vi.fn()))

		await act(async () => {
			fireEvent.click(screen.getByText('Check'))
		})

		expect(screen.getAllByText(ISSUE)).toHaveLength(1)
	})

	it.each([
		['no rule', undefined],
		['a rule', { rows: { row: { code: () => undefined } } }],
	])('keeps the issue on its row when a row before it goes, with %s', async (_, validate) => {
		renderUI(rows(vi.fn(), vi.fn(), validate))

		await submit(document.body)

		await act(async () => {
			fireEvent.click(screen.getByText('Remove 0'))
		})

		expect(screen.getAllByText(ISSUE)).toHaveLength(1)
	})
})

describe('the names of the required fields', () => {
	const values = { name: '', rows: [{}], other: [{}] }

	const required = (...names: string[]) => ({
		fields: Object.fromEntries(names.map((name) => [name, () => true])),
		issue: ISSUE,
	})

	it('names a field once, and leaves out a field of an absent row', () => {
		expect(
			validatedFields(
				{
					validate: { name: () => undefined },
					questions: undefined,
					required: required('name', 'rows.0.code', 'rows.1.code'),
				},
				values,
			),
		).toEqual(['name', 'rows.0.code'])
	})

	it('gives a list only the fields of its own rows', () => {
		expect(
			rowFields(
				{
					validate: undefined,
					questions: undefined,
					required: required('rows.0.code', 'other.0.code'),
				},
				values,
				'rows',
			),
		).toEqual(['rows.0.code'])
	})

	it('takes the test of the last control of a field', () => {
		const targets = createFormFieldTargets()

		const first = () => true

		const last = () => false

		targets.registerRequired('f', first)

		const end = targets.registerRequired('f', last)

		expect(targets.getRequired()).toEqual({ f: last })

		end()

		expect(targets.getRequired()).toEqual({ f: first })
	})
})
