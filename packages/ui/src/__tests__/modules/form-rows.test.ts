// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { formReducer } from '../../modules/form/engine/form-reducer'
import { seedRows } from '../../modules/form/engine/form-rows'
import type { FieldCheck, FormAction, FormState } from '../../modules/form/engine/types'
import type { FormRowChange } from '../../primitives/form/context'

type Stop = { place: string; note?: string }

type Trip = { name: string; stops: Stop[]; 'stops.0.place'?: string }

type State = FormState<Trip>

type SetValue = Extract<FormAction<Trip>, { type: 'set-value' }>

type Options = Partial<Pick<SetValue, 'validate' | 'questions' | 'validateOn'>>

const A: Stop = { place: 'a' }
const B: Stop = { place: 'b' }
const C: Stop = { place: 'c' }

function makeState(values: Trip = { name: '', stops: [A, B, C] }, state?: Partial<State>): State {
	return {
		values,
		defaults: values,
		errors: {},
		touched: {},
		external: {},
		dirty: {},
		checks: {},
		settledIssues: {},
		formError: null,
		submitted: null,
		...seedRows(values, 0),
		...state,
	}
}

const DEFAULTS = { validate: undefined, questions: undefined, validateOn: 'touched' } as const

const write = (state: State, name: string, value: unknown, options?: Options) =>
	formReducer(state, { type: 'set-value', name, value, ...DEFAULTS, ...options })

const change = (state: State, rowChange: FormRowChange, options?: Options) =>
	formReducer(state, {
		type: 'change-rows',
		list: 'stops',
		change: rowChange,
		...DEFAULTS,
		...options,
	})

const keys = (state: State) => state.rows.stops?.map((row) => row.key)

const places = (state: State) => state.values.stops.map((stop) => stop.place)

const makeCheck = (about: string): FieldCheck => ({
	about,
	ask: () => Promise.resolve(undefined),
	wait: 0,
})

const questions = { stops: { row: { place: { ask: async () => undefined } } } }

const need = (value: string) => (value ? undefined : 'Enter a place.')

describe('a write of a field in a row', () => {
	it('writes the field, and keeps each other row and each key', () => {
		const state = makeState()

		const next = write(state, 'stops.1.place', 'x')

		expect(places(next)).toEqual(['a', 'x', 'c'])

		expect(next.values.stops[0]).toBe(A)

		expect(next.rows).toBe(state.rows)
	})

	it('changes nothing for a row that is not there', () => {
		const state = makeState()

		expect(write(state, 'stops.3.place', 'x')).toBe(state)
	})

	it('writes a key of the values that has the form of a path', () => {
		const next = write(
			makeState({ name: '', stops: [A], 'stops.0.place': '' }),
			'stops.0.place',
			'x',
		)

		expect(next.values).toEqual({ name: '', stops: [A], 'stops.0.place': 'x' })
	})

	it('validates the field and the list in the change mode, and no field that is not used', () => {
		const validate = {
			stops: { validate: () => 'List.', row: { place: () => 'Place.', note: () => 'Note.' } },
		}

		const next = write(makeState(), 'stops.1.place', 'x', { validate, validateOn: 'change' })

		expect(next.errors).toEqual({ stops: ['List.'], 'stops.1.place': ['Place.'] })
	})

	it('gives a rule the value, all the values, the row, and the index', () => {
		const place = vi.fn()

		const next = write(makeState(), 'stops.1.place', 'x', {
			validate: { stops: { row: { place } } },
			validateOn: 'change',
		})

		expect(place).toHaveBeenCalledExactlyOnceWith('x', next.values, { place: 'x' }, 1)
	})

	it('clears an external issue of the field and of the list', () => {
		const errors = { stops: ['Full.'], 'stops.0.place': ['A.'], 'stops.1.place': ['B.'] }

		const state = formReducer(makeState(), { type: 'set-errors-external', errors })

		const next = write(state, 'stops.1.place', 'x', { validateOn: 'change' })

		expect(next.errors).toEqual({
			stops: undefined,
			'stops.0.place': ['A.'],
			'stops.1.place': undefined,
		})

		expect(next.external).toEqual({ 'stops.0.place': true })
	})

	it('marks the field and the list dirty until the value is back', () => {
		const edited = write(makeState(), 'stops.1.place', 'x')

		expect(edited.dirty).toEqual({ stops: true, 'stops.1.place': true })

		expect(write(edited, 'stops.1.place', 'b').dirty).toEqual({})
	})

	it('compares a field to the first value of its own row after a move', () => {
		const moved = change(makeState(), { type: 'move', from: 2, to: 0 })

		expect(write(moved, 'stops.0.place', 'c').dirty).toEqual({ stops: true })

		expect(write(moved, 'stops.0.place', 'a').dirty).toEqual({
			stops: true,
			'stops.0.place': true,
		})
	})
})

describe('a change of the rows', () => {
	const entries = (state: State) => ({
		errors: state.errors,
		touched: state.touched,
		external: state.external,
		dirty: state.dirty,
		checks: state.checks,
	})

	const full = () =>
		makeState(undefined, {
			errors: { name: ['N.'], 'stops.0.place': ['A.'], 'stops.2.place': ['C.'] },
			touched: { name: true, 'stops.0.place': true, 'stops.2.place': true },
			external: { 'stops.0.place': true, 'stops.2.place': true },
			dirty: { 'stops.0.place': true, 'stops.2.place': true },
			checks: { 'stops.0.place': makeCheck('a'), 'stops.2.place': makeCheck('c') },
		})

	it('takes each entry of a row along when a row before it goes', () => {
		const state = full()

		const next = change(state, { type: 'remove', index: 0 })

		expect(places(next)).toEqual(['b', 'c'])

		expect(keys(next)).toEqual(['1', '2'])

		expect(entries(next)).toEqual({
			errors: { name: ['N.'], 'stops.1.place': ['C.'] },
			touched: { name: true, stops: true, 'stops.1.place': true },
			external: { 'stops.1.place': true },
			dirty: { stops: true, 'stops.1.place': true },
			checks: { 'stops.1.place': state.checks['stops.2.place'] },
		})
	})

	it('takes each entry of a row along in a move', () => {
		const next = change(full(), { type: 'move', from: 0, to: 2 })

		expect(places(next)).toEqual(['b', 'c', 'a'])

		expect(keys(next)).toEqual(['1', '2', '0'])

		expect(next.errors).toEqual({ name: ['N.'], 'stops.2.place': ['A.'], 'stops.1.place': ['C.'] })
	})

	it.each([
		{ index: undefined, at: 3 },
		{ index: 1, at: 1 },
		{ index: 9, at: 3 },
		{ index: -1, at: 0 },
	])('inserts a clean row with a new key at $at for the index $index', ({ index, at }) => {
		const next = change(full(), { type: 'insert', index, row: { place: 'x' } })

		expect(places(next)[at]).toBe('x')

		expect(keys(next)?.[at]).toBe('3')

		expect(Object.keys(entries(next).touched)).not.toContain(`stops.${at}.place`)

		expect(write(next, `stops.${at}.place`, 'x').dirty).not.toHaveProperty([`stops.${at}.place`])
	})

	it('adds the first row to a list that holds no value', () => {
		const empty = makeState({ name: '', stops: undefined } as unknown as Trip)

		const next = change(empty, { type: 'insert', row: A })

		expect(next.values.stops).toEqual([A])

		expect(keys(next)).toEqual(['0'])

		expect(change(empty, { type: 'remove', index: 0 })).toBe(empty)
	})

	it('keeps a write and an issue off a row that a list with no value does not have', () => {
		const empty = makeState({ name: '', stops: undefined } as unknown as Trip)

		expect(write(empty, 'stops.0.place', 'x')).toBe(empty)

		const failed = formReducer(empty, {
			type: 'set-errors-external',
			errors: { 'stops.0.place': ['Taken.'] },
		})

		expect(failed.errors).toEqual({ stops: ['Taken.'] })

		expect(change(failed, { type: 'insert', row: A }).errors).toEqual({ stops: undefined })
	})

	it('gives two inserts two keys', () => {
		const once = change(makeState(), { type: 'insert', row: { place: '' } })

		expect(keys(change(once, { type: 'insert', row: { place: '' } }))).toEqual([
			'0',
			'1',
			'2',
			'3',
			'4',
		])
	})

	it.each<FormRowChange>([
		{ type: 'remove', index: 3 },
		{ type: 'remove', index: -1 },
		{ type: 'move', from: 0, to: 3 },
		{ type: 'move', from: 3, to: 0 },
		{ type: 'move', from: 1, to: 1 },
	])('changes nothing for %o', (rowChange) => {
		const state = full()

		expect(change(state, rowChange)).toBe(state)
	})

	it('runs the rule of the list, and a rule that compares rows, on the new rows', () => {
		const twice = (value: string, values: Trip, _row: Stop, index: number) =>
			values.stops.some((stop, at) => at !== index && stop.place === value) ? 'Twice.' : undefined

		const validate = {
			stops: {
				validate: (stops: Stop[]) => (stops.length ? undefined : 'Add a place.'),
				row: { place: twice },
			},
		}

		const state = makeState({ name: '', stops: [A, A] }, { touched: { 'stops.1.place': true } })

		const compared = write(state, 'name', 'x', { validate })

		expect(compared.errors).toEqual({ 'stops.1.place': ['Twice.'] })

		const single = change(compared, { type: 'remove', index: 0 }, { validate })

		expect(single.errors).toEqual({ stops: undefined, 'stops.0.place': undefined })

		expect(change(single, { type: 'remove', index: 0 }, { validate }).errors.stops).toEqual([
			'Add a place.',
		])
	})

	it('clears an external issue of the list, and validates the list in the submit mode', () => {
		const validate = { stops: () => 'List.' }

		const external = { errors: { stops: ['Full.'] }, external: { stops: true } as const }

		const removal: FormRowChange = { type: 'remove', index: 0 }

		expect(change(makeState(undefined, external), removal).errors).toEqual({ stops: undefined })

		expect(
			change(makeState(undefined, external), removal, { validate, validateOn: 'submit' }).errors,
		).toEqual({ stops: ['List.'] })
	})

	it('does not ask again about a row that moves', () => {
		const asked = write(makeState(), 'stops.2.place', 'x', { questions, validateOn: 'change' })

		const next = change(asked, { type: 'remove', index: 0 }, { questions, validateOn: 'change' })

		expect(next.checks['stops.1.place']).toBe(asked.checks['stops.2.place'])
	})

	it('asks again about a changed row that has a result in the submit mode', () => {
		const checks = { 'stops.0.place': makeCheck('a'), 'stops.2.place': makeCheck('c') }

		const errors = { 'stops.0.place': undefined, 'stops.2.place': undefined }

		const next = write(makeState(undefined, { checks, errors }), 'stops.2.place', 'x', {
			questions,
			validateOn: 'submit',
		})

		expect(next.checks['stops.0.place']).toBe(checks['stops.0.place'])

		expect(next.checks['stops.2.place']?.about).not.toEqual(checks['stops.2.place'].about)
	})

	it('lands an answer at the row that asked, and drops the answer of a removed row', () => {
		const [first, last] = [makeCheck('a'), makeCheck('c')]

		const state = makeState(undefined, {
			checks: { 'stops.0.place': first, 'stops.2.place': last },
		})

		const next = formReducer(change(state, { type: 'remove', index: 0 }), {
			type: 'settle-checks',
			settled: [
				{ check: first, result: { issues: ['First.'] } },
				{ check: last, result: { issues: ['Last.'] } },
			],
		})

		expect(next.errors).toEqual({ 'stops.1.place': ['Last.'] })
	})
})

describe('the rows in the other actions', () => {
	it('makes new rows for a write of the whole list, and drops the entries of the old rows', () => {
		const state = makeState(undefined, { errors: { 'stops.0.place': ['A.'], name: ['N.'] } })

		const next = write(state, 'stops', [B])

		expect(keys(next)).toEqual(['3'])

		expect(next.errors).toEqual({ name: ['N.'] })

		expect(write(next, 'stops.0.place', 'b').dirty).toEqual({ stops: true })
	})

	it('has no rows after a write of no list, and has them again after a write of a list', () => {
		const none = write(makeState(), 'stops', undefined)

		expect(none.rows).toEqual({})

		expect(keys(write(none, 'stops', [A]))).toEqual(['3'])
	})

	it('keeps the key and the entries of a row by its position in a sync', () => {
		const state = makeState(undefined, {
			errors: { 'stops.1.place': ['B.'], 'stops.2.place': ['C.'] },
			dirty: { stops: true, 'stops.1.place': true },
			checks: { 'stops.0.place': makeCheck('a'), 'stops.1.place': makeCheck('b') },
		})

		const next = formReducer(state, {
			type: 'sync-values',
			values: { name: '', stops: [A, { place: 'x' }] },
			questions,
		})

		expect(keys(next)).toEqual(['0', '1'])

		expect(next.errors).toEqual({ 'stops.1.place': ['B.'] })

		expect(next.dirty).toEqual({})

		expect(next.checks).toEqual({ 'stops.0.place': state.checks['stops.0.place'] })

		expect(write(next, 'stops.1.place', 'x').dirty).toEqual({})
	})

	it('gives a row that a sync adds a new key', () => {
		const values = { name: '', stops: [A, B, C, A] }

		expect(
			keys(formReducer(makeState(), { type: 'sync-values', values, questions: undefined })),
		).toEqual(['0', '1', '2', '6'])
	})

	it('gives each row a new key in a reset', () => {
		expect(keys(formReducer(makeState(), { type: 'reset' }))).toEqual(['3', '4', '5'])
	})

	it('gives an external issue of a row that is not there to the list', () => {
		const next = formReducer(makeState(), {
			type: 'set-errors-external',
			errors: {
				'stops.2.place': ['C.'],
				'stops.3.place': ['D.'],
				stops: ['Full.'],
				'stops.4.place': undefined,
			},
		})

		expect(next.errors).toEqual({ 'stops.2.place': ['C.'], stops: ['Full.', 'D.'] })

		expect(next.touched).toEqual({ 'stops.2.place': true, stops: true })
	})

	it.each([[[]], [undefined]])('marks no field of an absent row in the list %o', (stops) => {
		const state = makeState({ name: '', stops } as unknown as Trip)

		const validate = { stops: { row: { place: need } } }

		expect(
			formReducer(state, { type: 'set-touched', names: ['stops.0.place'], ...DEFAULTS, validate }),
		).toBe(state)
	})

	it('marks and validates each field of the rows with the name of the list', () => {
		const next = formReducer(makeState({ name: '', stops: [{ place: '' }, B] }), {
			type: 'set-touched',
			names: ['stops'],
			...DEFAULTS,
			validate: { stops: { row: { place: need, note: () => 'Note.' } } },
		})

		expect(next.touched).toEqual({
			stops: true,
			'stops.0.place': true,
			'stops.0.note': true,
			'stops.1.place': true,
			'stops.1.note': true,
		})

		expect(next.errors).toMatchObject({
			'stops.0.place': ['Enter a place.'],
			'stops.0.note': ['Note.'],
			'stops.1.place': undefined,
		})
	})
})
