import { formatFormPath } from '../../../primitives/form/form-path'
import { isThenable } from '../../../utilities/is-thenable'
import { FORM_OUTPUT, FORM_RULE } from './form-validate'
import type { Errors, FormListRow, SchemaValidators, ValidatorResult } from './types'

/**
 * A schema that gives the [Standard Schema](https://standardschema.dev) v1
 * interface under its `~standard` property. Zod from 3.24, Valibot from 1,
 * and ArkType from 2 give it. `ui` copies the part of the interface that
 * {@link schemaResolver} reads, and adds no dependency.
 *
 * `validate` gives a `value` when the input passes, or a list of `issues`.
 * The `value` is the output of the schema, after each coercion, default, and
 * transform. Each issue has a `message` and can have a `path`. A segment of
 * the path is a key, or an object that holds the key. `types` gives the type
 * of the output, and a schema library sets it.
 *
 * @remarks A schema with only a `safeParse` method, such as an older Zod or
 * an object written by hand, needs a `~standard` property that calls it.
 */
export type FormSchema = {
	readonly '~standard': {
		readonly version: 1
		readonly vendor: string
		readonly types?: { readonly input: unknown; readonly output: unknown } | undefined
		readonly validate: (value: unknown) =>
			| { readonly value: unknown; readonly issues?: undefined }
			| {
					readonly issues: ReadonlyArray<{
						readonly message: string
						readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> | undefined
					}>
			  }
			| Promise<unknown>
	}
}

/**
 * The type of the output of a schema: the `output` of its `types`, or `never`
 * when the schema gives no `types` or gives `unknown`. A submit then types the
 * output as the values (see `SchemaValidators`).
 *
 * @internal
 */
export type FormSchemaOutput<S extends FormSchema> = NonNullable<
	S['~standard']['types']
>['output'] extends infer O
	? unknown extends O
		? never
		: O
	: never

/** The result of one validation. @internal */
type FormSchemaResult = Exclude<ReturnType<FormSchema['~standard']['validate']>, Promise<unknown>>

/** One issue of a validation. @internal */
type FormSchemaIssue = NonNullable<FormSchemaResult['issues']>[number]

/**
 * The result of one validation: the issues of each field, the first issue of
 * the whole form, and the output of the schema, which is `undefined` when an
 * issue fails the values.
 *
 * @internal
 */
type ParsedResult<O> = {
	fields: Record<string, string[] | undefined>
	form: string | undefined
	output: O | undefined
}

/**
 * A blank row for each list whose rows have fields of their own. The keys of
 * the row are the names of the fields, so each key must be there. A field that
 * starts empty holds `undefined`.
 */
export type FormSchemaRows<T> = {
	[K in keyof T as [FormListRow<T[K]>] extends [never] ? never : K]?: {
		[F in keyof Required<FormListRow<T[K]>>]: FormListRow<T[K]>[F] | undefined
	}
}

/**
 * The name of the field that an issue is about, or `undefined` for an issue
 * about no field. The first segment of the path is the field. When the path
 * goes on to a field of a row in `rows`, that field takes the issue.
 *
 * @internal
 */
function issueField(
	path: FormSchemaIssue['path'],
	fields: ReadonlySet<string>,
	rows: Readonly<Record<string, object | undefined>>,
): string | undefined {
	const [list, index, field] = (path ?? []).map((segment) =>
		String(typeof segment === 'object' ? segment.key : segment),
	)

	if (list === undefined || !fields.has(list)) return undefined

	const row = rows[list]

	if (!row || field === undefined || !Object.hasOwn(row, field)) return list

	return formatFormPath({ list, index: Number(index), field })
}

/**
 * Groups issues by their field ({@link issueField}), keeps the order of the
 * schema, and removes a message that a field already has. The first issue
 * that is about no field is the issue of the whole form. Such an
 * issue has an empty or missing path, or a path that starts at a key that the
 * defaults do not hold, which no field shows.
 *
 * @internal
 */
function bucketIssues(
	issues: ReadonlyArray<FormSchemaIssue>,
	fields: ReadonlySet<string>,
	rows: Readonly<Record<string, object | undefined>>,
): Pick<ParsedResult<never>, 'fields' | 'form'> {
	const buckets: Record<string, string[] | undefined> = {}

	let form: string | undefined

	for (const issue of issues) {
		const key = issueField(issue.path, fields, rows)

		if (key === undefined) {
			form ??= issue.message

			continue
		}

		const bucket = buckets[key]

		if (bucket) {
			if (!bucket.includes(issue.message)) bucket.push(issue.message)
		} else buckets[key] = [issue.message]
	}

	return { fields: buckets, form }
}

/**
 * Changes a {@link FormSchema} into the `Validators<T>` map that `Form` reads.
 * The resolver calls `schema['~standard'].validate`, so each schema library
 * that gives Standard Schema works.
 *
 * @param schema - A {@link FormSchema} that validates the whole value record.
 * @param defaultValues - The defaults of the form. Their keys tell which field
 * validators the resolver makes.
 * @param rows - A blank row for each list whose issues go to the fields of a
 * row, such as `{ stops: { place: '', day: undefined } }`. Its keys tell which
 * fields a row has. An issue of the list that is about no such field goes to
 * the list. Without a blank row, each issue of the list goes to the list.
 * @returns A `SchemaValidators<T, O>` map with one validator for each field,
 * for the `validate` prop of `Form`. The map also gives the output of the
 * schema, so a submit gives `onSubmit` and `onSettled` the output, not the
 * values of the fields.
 * @typeParam T - The shape of the value record.
 * @typeParam S - The schema. The type of its output is `O`. When the schema
 * gives no `types`, `O` is `never`, and a submit types the output as `T` (see
 * {@link FormSchemaOutput}).
 * @remarks The resolver validates the whole schema once for each `values`
 * object, and keeps the result. Thus the field validators of one reducer pass,
 * a refinement across fields, and the output share one validation. A field
 * gets each issue whose path starts at the field, in the order of the schema,
 * and the same message only once. The issue of the form is the first issue
 * that is about no field. Its path is empty or missing, or it starts at a key
 * that `defaultValues` does not hold. A submit refuses on it, and `FormError`
 * and `FormErrorSummary` show it. Only a submit runs it, so it does not show while
 * the reader types. To show an issue at a field as the reader types, give the
 * issue a path that starts at the field, as Zod does with
 * `.refine(..., { path: ['…'] })`.
 *
 * When a validator of your own replaces the validator of a field, the field
 * does not show the issue of the schema. On a submit, that issue is then the
 * issue of the form.
 *
 * A schema validates synchronously. A schema with an async refinement throws a
 * `TypeError`, because each keystroke would send a request. Put the question in
 * the `checks` prop of `Form`.
 *
 * The store keeps the values of the fields, so a field never shows the
 * output, such as a trimmed string, while the reader types.
 */
export function schemaResolver<T extends Record<string, unknown>, S extends FormSchema>(
	schema: S,
	defaultValues: T,
	rows: FormSchemaRows<NoInfer<T>> = {},
): SchemaValidators<T, FormSchemaOutput<S>> {
	type O = FormSchemaOutput<S>

	const keys = Object.keys(defaultValues) as Array<keyof T & string>

	const fields: ReadonlySet<string> = new Set(keys)

	let cachedValues: T | undefined
	let cachedResult: ParsedResult<O> | undefined

	function resultFor(values: T): ParsedResult<O> {
		if (cachedResult && cachedValues === values) return cachedResult

		const result = schema['~standard'].validate(values)

		if (isThenable(result)) {
			throw new TypeError(
				'Form takes a schema that validates synchronously. Ask the server through the `checks` prop.',
			)
		}

		cachedValues = values
		cachedResult = parse(result, values)

		return cachedResult
	}

	// A result with no issue passes, also with an empty list of issues. Such a
	// result has no `value`, so its output is the values, as with no schema.
	function parse(result: FormSchemaResult, values: T): ParsedResult<O> {
		return result.issues?.length
			? { ...bucketIssues(result.issues, fields, rows), output: undefined }
			: { fields: {}, form: undefined, output: ('value' in result ? result.value : values) as O }
	}

	const validators: Record<string, unknown> = {}

	for (const key of keys) {
		const validate = (_value: unknown, values: T) => resultFor(values).fields[key]

		const blank = (rows as Record<string, object | undefined>)[key]

		validators[key] = blank ? { validate, row: rowValidators(key, blank) } : validate
	}

	// The rule of each field of a row of `list`. The keys of `blank` name the fields.
	function rowValidators(list: string, blank: object) {
		const row: Record<
			string,
			(value: unknown, values: T, row: unknown, index: number) => ValidatorResult
		> = {}

		for (const field in blank) {
			row[field] = (_value, values, _row, index) =>
				resultFor(values).fields[formatFormPath({ list, index, field })]
		}

		return row
	}

	return Object.assign(validators, {
		[FORM_RULE]: (values: T, errors: Errors) => {
			const { form, fields } = resultFor(values)

			// An issue that its field does not show is an issue of the whole form.
			return form ?? Object.entries(fields).find(([key]) => !errors[key])?.[1]?.[0]
		},
		// A submit reads the output only for values that pass, so it is set.
		[FORM_OUTPUT]: (values: T) => resultFor(values).output as O,
	}) as SchemaValidators<T, O>
}
