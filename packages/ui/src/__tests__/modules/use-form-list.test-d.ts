import { describe, expectTypeOf, it } from 'vitest'
import type {
	FormHelpers,
	FormProps,
	FormSchema,
	SubmitResult,
	useFormList,
} from '../../modules/form'
import { schemaResolver } from '../../modules/form'

type Row = { code: string; note?: string }

type Values = { name: string; rows: Row[]; tags: string[]; extra?: Row[] }

type Names = keyof NonNullable<SubmitResult<Values>['fieldErrors']>

type Validate = NonNullable<FormProps<Values>['validate']>

declare const schema: FormSchema

declare const defaults: Values

describe('the name of a field', () => {
	it('is a key of the values or the path of a field in a row', () => {
		expectTypeOf<Names>().toEqualTypeOf<
			| 'name'
			| 'rows'
			| 'tags'
			| 'extra'
			| `rows.${number}.code`
			| `rows.${number}.note`
			| `extra.${number}.code`
			| `extra.${number}.note`
		>()

		expectTypeOf<keyof Parameters<FormHelpers<Values>['setErrors']>[0]>().toEqualTypeOf<Names>()
	})

	it('takes only a field of the row in useFormList', () => {
		type Name = ReturnType<typeof useFormList<Row>>['rows'][number]['name']

		expectTypeOf<Parameters<Name>[0]>().toEqualTypeOf<'code' | 'note'>()
	})
})

describe('the rules of a list', () => {
	it('gives a rule of a row the value, the values, the row, and the index', () => {
		const validate: Validate = {
			rows: {
				row: {
					code: (value, values, row, index) => {
						expectTypeOf(value).toEqualTypeOf<string>()

						expectTypeOf(values).toEqualTypeOf<Values>()

						expectTypeOf(row).toEqualTypeOf<Row>()

						expectTypeOf(index).toEqualTypeOf<number>()

						return undefined
					},
				},
			},
		}

		expectTypeOf(validate).toExtend<Validate>()
	})

	it('refuses a rule for a field that the row does not have, and rows of text', () => {
		// @ts-expect-error A row has no `nope`.
		const nope: Validate = { rows: { row: { nope: () => undefined } } }

		// @ts-expect-error A list of text has no fields.
		const text: Validate = { tags: { row: { length: () => undefined } } }

		expectTypeOf([nope, text]).toExtend<Validate[]>()
	})
})

describe('schemaResolver', () => {
	it('wants each key of the blank row, and only a list of objects', () => {
		schemaResolver(schema, defaults, { rows: { code: '', note: undefined } })

		// @ts-expect-error The blank row has no `note`, so its issues find no field.
		schemaResolver(schema, defaults, { rows: { code: '' } })

		// @ts-expect-error A list of text has no fields.
		schemaResolver(schema, defaults, { tags: {} })
	})
})
