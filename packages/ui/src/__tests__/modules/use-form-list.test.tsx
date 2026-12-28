import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { DateInput } from '../../components/date-input'
import { Fieldset, Message } from '../../components/fieldset'
import { Input } from '../../components/input'
import { List, ListItem } from '../../components/list'
import type { FormProps, FormSchema } from '../../modules/form'
import {
	Form,
	FormSubmit,
	schemaResolver,
	useFormActions,
	useFormList,
	useFormStatus,
} from '../../modules/form'
import { act, deferred, fireEvent, present, renderUI, screen, setupUser } from '../helpers'

type Row = { code: string; note?: string; day?: Date }

type Values = { rows: Row[] }

/** Counts the renders of the list, not of the controls in it. */
const listRender = vi.fn()

function Rows() {
	const list = useFormList<Row>('rows')

	listRender()

	return (
		<>
			<List items={list.rows} getKey={(row) => row.key} aria-label="Rows" keepFocusOnRemove>
				{(row) => (
					<ListItem>
						<Input name={row.name('code')} aria-label={`Code ${row.index}`} />
						<DateInput name={row.name('day')} aria-label={`Day ${row.index}`} />
						<div data-testid={`code-${row.index}`}>
							<Message name={row.name('code')} />
						</div>
						<div data-testid={`note-${row.index}`}>
							<Message name={row.name('note')} />
						</div>
						<button type="button" onClick={() => list.move(row.index, 0)}>
							First {row.index}
						</button>
						<button type="button" onClick={() => list.remove(row.index)}>
							Remove {row.index}
						</button>
					</ListItem>
				)}
			</List>
			<button type="button" onClick={() => list.append({ code: '' })}>
				Add
			</button>
			<button type="button" onClick={() => list.insert(0, { code: 'new' })}>
				Add first
			</button>
			<button
				type="button"
				onClick={() => {
					list.append({ code: 'x' })

					list.append({ code: 'y' })
				}}
			>
				Add two
			</button>
			<div data-testid="list">
				<Message name="rows" />
			</div>
		</>
	)
}

function renderRows(
	props: Partial<FormProps<Values>>,
	rows: Row[] = [{ code: 'a' }, { code: 'b' }],
) {
	return renderUI(
		<Form<Values> validateOn="touched" defaultValues={{ rows }} {...props}>
			<Rows />
			<FormSubmit>Save</FormSubmit>
		</Form>,
	)
}

const text = (id: string) => screen.getByTestId(id).textContent

const button = (name: string) => screen.getByRole('button', { name })

const codes = () =>
	screen.queryAllByRole<HTMLInputElement>('textbox', { name: /^Code/ }).map((input) => input.value)

const need = (value: string) => (value ? undefined : 'Enter a code.')

describe('useFormList', () => {
	it('binds a control and a message to a field of a row, and submits plain rows', async () => {
		const user = setupUser()

		const onSubmit = vi.fn()

		renderRows({ onSubmit, validate: { rows: { row: { code: need } } } })

		await user.clear(screen.getByLabelText('Code 1'))

		await user.click(button('Save'))

		expect([text('code-0'), text('code-1')]).toEqual(['', 'Enter a code.'])

		expect(document.activeElement).toBe(screen.getByLabelText('Code 1'))

		await user.type(screen.getByLabelText('Code 1'), 'z')

		await user.click(button('Save'))

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ rows: [{ code: 'a' }, { code: 'z' }] })
	})

	it('does not render the list again while the reader types in a row', async () => {
		const user = setupUser()

		renderRows({})

		listRender.mockClear()

		await user.type(screen.getByLabelText('Code 1'), 'hello')

		expect(codes()).toEqual(['a', 'bhello'])

		expect(listRender).not.toHaveBeenCalled()
	})

	it('moves the focus to the first control of the row that it adds', async () => {
		const user = setupUser()

		renderRows({})

		await user.click(button('Add'))

		expect(document.activeElement).toBe(screen.getByLabelText('Code 2'))

		await user.click(button('Add first'))

		expect(codes()).toEqual(['new', 'a', 'b', ''])

		expect(document.activeElement).toBe(screen.getByLabelText('Code 0'))
	})

	it('adds each row of two calls in one event', async () => {
		const user = setupUser()

		renderRows({})

		await user.click(button('Add two'))

		expect(codes()).toEqual(['a', 'b', 'x', 'y'])

		expect(document.activeElement).toBe(screen.getByLabelText('Code 3'))
	})

	it('keeps the focus in the list for each row that the reader removes, then after it', async () => {
		const user = setupUser()

		renderRows({}, [{ code: 'a' }, { code: 'b' }, { code: 'c' }])

		await user.click(button('Remove 1'))

		expect(codes()).toEqual(['a', 'c'])

		expect(document.activeElement).toBe(button('Remove 1'))

		await user.click(button('Remove 1'))

		expect(document.activeElement).toBe(button('Remove 0'))

		await user.click(button('Remove 0'))

		expect(document.activeElement).toBe(button('Add'))
	})

	it('keeps a half-typed date and an answer that waits with their row', async () => {
		const user = setupUser()

		const answers: Record<string, ReturnType<typeof deferred<string | undefined>>> = {}

		const ask = (code: string) => {
			const answer = deferred<string | undefined>()

			answers[code] = answer

			return answer.promise
		}

		renderRows(
			{ validateOn: 'change', checks: { rows: { row: { code: { ask, debounce: 0 } } } } },
			[{ code: 'a' }, { code: 'b' }, { code: 'c' }],
		)

		await user.type(screen.getByLabelText('Code 2'), 'x')

		await user.type(screen.getByLabelText('Day 2'), '03')

		const typed = screen.getByLabelText<HTMLInputElement>('Day 2').value

		expect(typed).not.toBe('')

		await user.type(screen.getByLabelText('Code 0'), 'y')

		await user.click(button('First 2'))

		await user.click(button('Remove 1'))

		expect(codes()).toEqual(['cx', 'b'])

		expect(screen.getByLabelText<HTMLInputElement>('Day 0').value).toBe(typed)

		await act(async () => {
			answers.cx?.resolve('Taken.')

			answers.ay?.resolve('Wrong row.')
		})

		expect([text('code-0'), text('code-1')]).toEqual(['Taken.', ''])

		// The row that moved kept its question, so nothing asked again.
		expect(Object.keys(answers)).toEqual(['cx', 'ay'])
	})

	it('puts a server issue at the row that its path names, and moves it with the row', async () => {
		const user = setupUser()

		renderRows({ onSubmit: () => ({ fieldErrors: { 'rows.1.code': 'Taken.' } }) })

		await user.click(button('Save'))

		expect(text('code-1')).toBe('Taken.')

		expect(document.activeElement).toBe(screen.getByLabelText('Code 1'))

		await user.click(button('Remove 0'))

		expect(text('code-0')).toBe('Taken.')
	})

	it('shows the rule of the list when the last row goes', async () => {
		const user = setupUser()

		const validate = (rows: Row[]) => (rows.length ? undefined : 'Add a row.')

		renderRows({ validate: { rows: { validate, row: {} } } }, [{ code: 'a' }])

		await user.click(button('Remove 0'))

		expect(text('list')).toBe('Add a row.')

		await user.click(button('Add'))

		expect(text('list')).toBe('')
	})

	it('marks the row that the reader left when a drag moves it before the end of the press', () => {
		function Sort() {
			const { move } = useFormList<Row>('rows')

			return (
				<button type="button" onPointerMove={() => move(0, 1)}>
					Drag
				</button>
			)
		}

		renderUI(
			<Form<Values>
				validateOn="touched"
				defaultValues={{ rows: [{ code: '' }, { code: '' }] }}
				validate={{ rows: { row: { code: () => 'Enter a code.' } } }}
			>
				<Rows />
				<Sort />
			</Form>,
		)

		fireEvent.pointerDown(button('Drag'))

		fireEvent.blur(screen.getByLabelText('Code 0'))

		fireEvent.pointerMove(button('Drag'))

		fireEvent.mouseUp(button('Drag'))

		expect(screen.getByTestId('code-0')).toBeEmptyDOMElement()

		expect(screen.getByTestId('code-1')).toHaveTextContent('Enter a code.')
	})

	it('moves a row that the reader sorts in a List', async () => {
		const user = setupUser()

		function Sorted() {
			const { rows, move } = useFormList<Row>('rows')

			return (
				<List
					items={rows}
					getKey={(row) => row.key}
					onReorder={(_, { from, to }) => move(from, to)}
				>
					{(row) => (
						<ListItem>
							<Input name={row.name('code')} aria-label={`Code ${row.index}`} />
						</ListItem>
					)}
				</List>
			)
		}

		renderUI(
			<Form<Values> defaultValues={{ rows: [{ code: 'a' }, { code: 'b' }, { code: 'c' }] }}>
				<Sorted />
			</Form>,
		)

		present(screen.getAllByRole('listitem')[0], 'first row').focus()

		await user.keyboard(' {ArrowDown}{ArrowDown}')

		expect(codes()).toEqual(['b', 'c', 'a'])

		await user.keyboard('{Escape}')

		expect(codes()).toEqual(['a', 'b', 'c'])
	})

	it('changes no row while the scope is locked', async () => {
		const user = setupUser()

		renderUI(
			<Form<Values> defaultValues={{ rows: [{ code: 'a' }] }}>
				<Fieldset readOnly>
					<Rows />
				</Fieldset>
			</Form>,
		)

		await user.click(button('Remove 0'))

		await user.click(button('Add'))

		expect(codes()).toEqual(['a'])
	})

	it('changes no row while a submit runs, and changes rows again after it', async () => {
		const user = setupUser()

		const saved = deferred<void>()

		renderRows({ onSubmit: () => saved.promise })

		await user.click(button('Save'))

		await user.click(button('Add'))

		expect(codes()).toEqual(['a', 'b'])

		await act(async () => saved.resolve())

		await user.click(button('Add'))

		expect(codes()).toEqual(['a', 'b', ''])
	})

	it('has no rows outside a form, and its commands do nothing', async () => {
		const user = setupUser()

		renderUI(<Rows />)

		await user.click(button('Add'))

		expect(codes()).toEqual([])
	})

	it('moves the focus to no row that a reset or a write of the list makes', async () => {
		const user = setupUser()

		function Load() {
			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setValue('rows', [{ code: 'z' }])}>
					Load
				</button>
			)
		}

		renderUI(
			<Form<Values> defaultValues={{ rows: [{ code: 'a' }] }}>
				<Rows />
				<Load />
			</Form>,
		)

		await user.click(button('Load'))

		expect(codes()).toEqual(['z'])

		expect(document.activeElement).toBe(button('Load'))
	})

	it('covers the fields of the rows with the name of the list', async () => {
		const user = setupUser()

		function Step() {
			const [names] = useState(['rows'])

			const status = useFormStatus(names)

			const actions = useFormActions()

			return (
				<button type="button" onClick={() => actions?.setTouched(names)}>
					{status?.valid ? 'Next' : 'Fix the step'}
					{status?.validating ? ' (checking)' : null}
				</button>
			)
		}

		const answer = deferred<string | undefined>()

		renderUI(
			<Form<Values>
				validateOn="touched"
				defaultValues={{ rows: [{ code: '' }] }}
				validate={{ rows: { row: { code: need } } }}
				checks={{ rows: { row: { code: { ask: () => answer.promise, debounce: 0 } } } }}
			>
				<Rows />
				<Step />
			</Form>,
		)

		await user.click(button('Next'))

		expect(text('code-0')).toBe('Enter a code.')

		expect(button('Fix the step')).toBeInTheDocument()

		await user.type(screen.getByLabelText('Code 0'), 'x')

		expect(button('Next (checking)')).toBeInTheDocument()

		await act(async () => answer.resolve(undefined))

		expect(button('Next')).toBeInTheDocument()
	})

	it('reads and writes a field of a row by its name', async () => {
		const user = setupUser()

		function Shout() {
			const actions = useFormActions()

			return (
				<button
					type="button"
					onClick={() => actions?.setValue('rows.1.code', `${actions.getValue('rows.1.code')}!`)}
				>
					Shout
				</button>
			)
		}

		renderUI(
			<Form<Values> defaultValues={{ rows: [{ code: 'a' }, { code: 'b' }] }}>
				<Rows />
				<Shout />
			</Form>,
		)

		await user.click(button('Shout'))

		expect(codes()).toEqual(['a', 'b!'])
	})

	it('drops the dirty flag of the form when the rows are back at their defaults', async () => {
		const user = setupUser()

		function Status() {
			return <output>{useFormStatus()?.dirty ? 'Dirty' : 'Clean'}</output>
		}

		renderUI(
			<Form<Values> defaultValues={{ rows: [{ code: 'a' }, { code: 'b' }] }}>
				<Rows />
				<Status />
			</Form>,
		)

		await user.click(button('First 1'))

		expect(screen.getByRole('status')).toHaveTextContent('Dirty')

		// The second row now holds the values of the first default, and the first
		// row the values of the second one, so each differs from its own start.
		for (const [index, code] of ['a', 'b'].entries()) {
			await user.clear(screen.getByLabelText(`Code ${index}`))

			await user.type(screen.getByLabelText(`Code ${index}`), code)
		}

		expect(screen.getByRole('status')).toHaveTextContent('Clean')
	})
})

describe('schemaResolver with a blank row', () => {
	const schema: FormSchema = {
		'~standard': {
			version: 1,
			vendor: 'test',
			validate: (value) => {
				const { rows } = value as Values

				const issues = rows.flatMap((row, index) => [
					...(row.code ? [] : [{ message: 'Enter a code.', path: ['rows', index, 'code'] }]),
					...(row.note
						? []
						: [{ message: 'Enter a note.', path: ['rows', { key: index }, 'note'] }]),
					...(row.code === 'odd' ? [{ message: 'Odd row.', path: ['rows', index] }] : []),
					...(row.code === 'far' ? [{ message: 'Too far.', path: ['rows', index, 'map'] }] : []),
				])

				return issues.length > 0 ? { issues } : { value }
			},
		},
	}

	const defaults: Values = { rows: [{ code: '' }, { code: 'odd', note: 'n' }] }

	it('puts each issue at its field, and an issue about no field of the row at the list', async () => {
		const user = setupUser()

		const blank = { rows: { code: '', note: undefined, day: undefined } }

		renderRows({ validate: schemaResolver(schema, defaults, blank) }, defaults.rows)

		await user.click(button('Save'))

		expect([text('code-0'), text('note-0'), text('code-1'), text('note-1')]).toEqual([
			'Enter a code.',
			'Enter a note.',
			'',
			'',
		])

		expect(text('list')).toBe('Odd row.')

		await user.clear(screen.getByLabelText('Code 1'))

		await user.type(screen.getByLabelText('Code 1'), 'far')

		expect(text('list')).toBe('Too far.')
	})

	it('puts each issue at the list without a blank row', async () => {
		const user = setupUser()

		renderRows({ validate: schemaResolver(schema, defaults) }, defaults.rows)

		await user.click(button('Save'))

		expect(text('list')).toBe('Enter a code.')

		expect(text('code-0')).toBe('')
	})
})
