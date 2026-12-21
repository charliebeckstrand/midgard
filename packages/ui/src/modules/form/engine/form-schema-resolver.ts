import { isThenable } from '../../../utilities/is-thenable'
import { FORM_OUTPUT, FORM_RULE, shareValidation } from './form-validate'
import type { SchemaValidators, Validator } from './types'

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

/** The result of one validation, which `validate` gives or a promise of `validate` holds. @internal */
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
 * The key of the first segment of a path, or `undefined` when the path is
 * empty or missing.
 *
 * @internal
 */
function headKey(path: FormSchemaIssue['path']): PropertyKey | undefined {
	const head = path?.[0]

	return typeof head === 'object' ? head.key : head
}

/**
 * Groups issues by the first segment of the path, keeps the order of the
 * schema, and removes a message that a field already has. The first issue
 * that is about no field of `fields` is the issue of the whole form. Such an
 * issue has an empty or missing path, or a path that starts at a key that the
 * defaults do not hold, which no field shows.
 *
 * @internal
 */
function bucketIssues(
	issues: ReadonlyArray<FormSchemaIssue>,
	fields: ReadonlySet<string>,
): Pick<ParsedResult<never>, 'fields' | 'form'> {
	const buckets: Record<string, string[] | undefined> = {}

	let form: string | undefined

	for (const issue of issues) {
		const head = headKey(issue.path)

		const key = head === undefined ? undefined : String(head)

		if (key === undefined || !fields.has(key)) {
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
 * A schema that validates asynchronously, such as a schema with an async
 * refinement, gives each field validator, the rule, and the output a promise
 * of the one validation. `Form` waits for it, as for each validator that
 * returns a promise. The resolver keeps no rejected promise, so a retry with
 * the same values validates again.
 *
 * The store keeps the values of the fields, so a field never shows the
 * output, such as a trimmed string, while the reader types.
 */
export function schemaResolver<T extends Record<string, unknown>, S extends FormSchema>(
	schema: S,
	defaultValues: T,
): SchemaValidators<T, FormSchemaOutput<S>> {
	type O = FormSchemaOutput<S>

	const keys = Object.keys(defaultValues) as Array<keyof T & string>

	const fields: ReadonlySet<string> = new Set(keys)

	let cachedValues: T | undefined
	let cachedResult: ParsedResult<O> | Promise<ParsedResult<O>> | undefined

	function resultFor(values: T): ParsedResult<O> | Promise<ParsedResult<O>> {
		if (cachedResult && cachedValues === values) return cachedResult

		const result = schema['~standard'].validate(values)

		const parsed = isThenable(result)
			? Promise.resolve(result).then((settled) => parse(settled as FormSchemaResult, values))
			: parse(result, values)

		cachedValues = values
		cachedResult = parsed

		// A rejected validation, such as a request that fails, is no result. The
		// next submit of the same values validates again.
		if (isThenable(parsed)) {
			parsed.then(undefined, () => {
				if (cachedResult === parsed) cachedResult = undefined
			})
		}

		return parsed
	}

	// A result with no issue passes, also with an empty list of issues. Such a
	// result has no `value`, so its output is the values, as with no schema.
	function parse(result: FormSchemaResult, values: T): ParsedResult<O> {
		return result.issues?.length
			? { ...bucketIssues(result.issues, fields), output: undefined }
			: { fields: {}, form: undefined, output: ('value' in result ? result.value : values) as O }
	}

	// Reads one part of the result, and waits with it when the schema waits.
	function read<R>(values: T, part: (result: ParsedResult<O>) => R): R | Promise<R> {
		const result = resultFor(values)

		return isThenable(result) ? result.then(part) : part(result)
	}

	const validators: Record<string, Validator<T, keyof T>> = {}

	for (const key of keys)
		validators[key] = shareValidation((_value: T[keyof T], values: T) =>
			read(values, (result) => result.fields[key]),
		)

	return Object.assign(validators, {
		[FORM_RULE]: (values: T) => read(values, (result) => result.form),
		// A submit reads the output only for values that pass, so it is set.
		[FORM_OUTPUT]: (values: T) => read(values, (result) => result.output as O),
	}) as SchemaValidators<T, O>
}
