import type { DensityStep } from '../../../core/density/steps.ts'
import type { DefaultValue, Media } from '../../plugin/api.ts'
import { PARAMS } from '../names.ts'

// The fields of a playground and their values. The docs plugin builds the
// fields (`plugin/fields.ts`), and the playground renders them
// (`example-playground.tsx`).

/**
 * The value of a field: a literal, or a value for each breakpoint, which only
 * the default of a responsive prop is.
 */
export type Value = DefaultValue

/** A value for each field, by the name of its prop. An omitted value leaves the prop unset. */
export type Values = { readonly [prop: string]: Value | undefined }

/** What each field has. */
export type FieldBase = {
	/** The name of the prop. */
	name: string
	/** The key of the slot that takes the value: the tag of an element, or {@link PARAMS} (`plugin/playground-source.ts`). */
	slot: string
	/**
	 * The prop always has a value, so an empty field keeps the value in the
	 * source. A required prop does, and so does a parameter with a default,
	 * because an omitted parameter takes that default.
	 */
	required?: true
	/** The one kind of device on which the prop has an effect, from its `@media` tag. */
	media?: Media
}

/** A field that picks one value of a union of literals. */
export type ChoiceField = FieldBase & {
	kind: 'choice'
	values: readonly Value[]
	default?: Value
	/** The default is the density step of the scope of the page ({@link withScope}). */
	scoped?: true
	/** The value in the source. A field with none starts at its default. */
	start?: Value
}

/** A field that takes any text or any number. */
export type FreeField = FieldBase & {
	kind: 'text' | 'number'
	default?: string | number
	/** The value in the source. A field with none starts at its default, or empty. */
	start?: string | number
	/** The lowest value of a number field, from the `@minimum` tag of the prop. */
	min?: number
	/** The highest value of a number field, from the `@maximum` tag of the prop. */
	max?: number
	/**
	 * The step of a number field. No tag gives it. It comes from the values of
	 * the field (`plugin/fields.ts`).
	 */
	step?: number
}

export type Field = ChoiceField | FreeField

/** `fields` with `step`, the density step of the scope, as the default of each field that is `scoped`. */
export function withScope(fields: readonly Field[], step: DensityStep): Field[] {
	return fields.map((field) =>
		field.kind === 'choice' && field.scoped ? { ...field, default: step } : field,
	)
}

/** The first value of a field: the value in the source, else the default. */
export function getStart(field: Field): Value | undefined {
	return field.start ?? field.default
}

/** Tells if a choice field has the option "None", which omits the prop. */
export function isUnsettable(field: ChoiceField): boolean {
	return field.default === undefined && !field.required
}

/**
 * Tells if `a` and `b` are the same value. A value for each breakpoint is an
 * object, and the fields come from JSON, so the default is a copy of its option.
 */
export function sameValue(a: Value | undefined, b: Value | undefined): boolean {
	return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Tells if `value` is a value of `field`. An omitted value is one for a free
 * field, and for a choice field that has the option "None"
 * ({@link isUnsettable}).
 */
export function accepts(field: Field, value: Value | undefined): boolean {
	if (field.kind !== 'choice') {
		return value === undefined || typeof value === (field.kind === 'number' ? 'number' : 'string')
	}

	if (value === undefined) return isUnsettable(field)

	return field.values.some((option) => sameValue(option, value))
}

/**
 * The value of each field: the value that the reader picked, when it is a
 * value of the field, else the start of the field.
 */
export function resolveValues(fields: readonly Field[], picked: Values): Values {
	return Object.fromEntries(
		fields.map((field) => [
			field.name,
			Object.hasOwn(picked, field.name) && accepts(field, picked[field.name])
				? picked[field.name]
				: getStart(field),
		]),
	)
}

/**
 * The props that the fields set, by the key of their slot. An omitted value
 * removes the attribute that the source has.
 */
export type Edits = { readonly [slot: string]: Values }

/**
 * The edits that `values` make to the source: each value that is not the
 * value of the source. The instance renders them, and "Show code" shows them.
 */
export function toEdits(fields: readonly Field[], values: Values): Edits {
	const edits: { [slot: string]: { [prop: string]: Value | undefined } } = {}

	for (const field of fields) {
		const value = values[field.name]

		if (sameValue(value, getStart(field)) || (value === undefined && field.required)) continue

		// The default is the omitted prop, so the code stays short. A parameter has
		// its default in the source, so it takes each value.
		const isOmitted = field.slot !== PARAMS && sameValue(value, field.default)

		edits[field.slot] = { ...edits[field.slot], [field.name]: isOmitted ? undefined : value }
	}

	return edits
}
