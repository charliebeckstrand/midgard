import type { WithFormRule } from './form-validate'
import { FORM_RULE } from './form-validate'
import type { Validators } from './types'

/**
 * A schema that gives the [Standard Schema](https://standardschema.dev) v1
 * interface under its `~standard` property. Zod from 3.24, Valibot from 1,
 * and ArkType from 2 give it. `ui` copies the part of the interface that
 * {@link schemaResolver} reads, and adds no dependency.
 *
 * `validate` gives a `value` when the input passes, or a list of `issues`.
 * Each issue has a `message` and can have a `path`. A segment of the path is
 * a key, or an object that holds the key.
 *
 * @remarks A schema with only a `safeParse` method, such as an older Zod or
 * an object written by hand, needs a `~standard` property that calls it.
 */
export type FormSchema = {
	readonly '~standard': {
		readonly version: 1
		readonly vendor: string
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

/** The result of one validation that `validate` gives synchronously. @internal */
type FormSchemaResult = Exclude<ReturnType<FormSchema['~standard']['validate']>, Promise<unknown>>

/** One issue of a validation. @internal */
type FormSchemaIssue = NonNullable<FormSchemaResult['issues']>[number]

/** The issues of one validation: the issues of each field, and the first issue of the whole form. @internal */
type ParsedIssues = { fields: Record<string, string[] | undefined>; form: string | undefined }

const NO_ISSUES: ParsedIssues = { fields: {}, form: undefined }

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
 * with no field (an empty or missing path) is the issue of the whole form.
 *
 * @internal
 */
function bucketIssues(issues: ReadonlyArray<FormSchemaIssue>): ParsedIssues {
	const buckets: Record<string, string[] | undefined> = {}

	let form: string | undefined

	for (const issue of issues) {
		const head = headKey(issue.path)

		if (head === undefined) {
			form ??= issue.message

			continue
		}

		const key = String(head)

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
 * @returns A `Validators<T>` map with one validator for each field, for the
 * `validate` prop of `Form`.
 * @typeParam T - The shape of the value record.
 * @throws {TypeError} When `validate` returns a promise. `Form` validates
 * synchronously, so a schema with an async refinement cannot pass as valid.
 * @remarks The resolver validates the whole schema once for each `values`
 * object, and keeps the result. The field validators of one reducer pass thus
 * share one validation, and so does a refinement across fields. A field gets
 * each issue whose path starts at the field, in the order of the schema, and
 * the same message only once. The first issue with an empty or missing path
 * is the issue of the form. A submit refuses on it, and `FormError` and
 * `FormErrorSummary` show it. Only a submit runs it, so it does not show while
 * the reader types. To show an issue at a field as the reader types, give the
 * issue a path that starts at the field, as Zod does with
 * `.refine(..., { path: ['…'] })`.
 */
export function schemaResolver<T extends Record<string, unknown>>(
	schema: FormSchema,
	defaultValues: T,
): Validators<T> {
	let cachedValues: T | undefined
	let cachedIssues: ParsedIssues = NO_ISSUES

	function issuesFor(values: T): ParsedIssues {
		if (cachedValues === values) return cachedIssues

		const result = schema['~standard'].validate(values)

		if (result instanceof Promise) {
			throw new TypeError(
				'schemaResolver: the schema validates asynchronously. Form validates synchronously, so remove the async refinement from the schema.',
			)
		}

		const issues = result.issues ? bucketIssues(result.issues) : NO_ISSUES

		cachedValues = values
		cachedIssues = issues

		return issues
	}

	const validators = {} as Validators<T>

	for (const key of Object.keys(defaultValues) as Array<keyof T>) {
		validators[key] = ((_value, values) =>
			issuesFor(values).fields[String(key)]) as Validators<T>[keyof T]
	}

	const withRule: WithFormRule<T> = validators

	withRule[FORM_RULE] = (values) => issuesFor(values).form

	return withRule
}
