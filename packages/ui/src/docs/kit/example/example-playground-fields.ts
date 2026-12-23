import type { DensityStep } from '../../../core/density/steps.ts'
import { isDensityStep } from '../../../core/density/steps.ts'
import { capitalizeFirst } from '../../../utilities/capitalize-first.ts'
import type { BarrelApi, DefaultValue, Literal, Media, PropApi } from '../../plugin/api.ts'
import type { PlaygroundMeta } from '../../plugin/examples.ts'
import { PARAMS } from '../names.ts'

// The fields of a playground, from the API data of its component and of its
// parts, and from the values in its source. The playground renders them
// (`example-playground.tsx`).

/**
 * The value of a field: a literal, or a value for each breakpoint, which only
 * the default of a responsive prop is.
 */
export type Value = DefaultValue

/** A value for each field, by the name of its prop. An omitted value leaves the prop unset. */
export type Values = { readonly [prop: string]: Value | undefined }

/** What each field has. */
type FieldBase = {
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
	 * the field ({@link getGridStep}).
	 */
	step?: number
}

export type Field = ChoiceField | FreeField

/** The `min` and the `max` of a number field. */
type Range = Pick<FreeField, 'min' | 'max'>

/** What a page tells about the fields of its playground. */
export type FieldOptions = {
	/**
	 * The component whose props get the fields. The default is the component of
	 * the page (`plugin/playground-source.ts`). Give it for a page whose props
	 * are on a part, such as `DialogPanel`.
	 */
	component?: string
	/** The props that get no field. */
	omit?: readonly string[]
	/**
	 * The values of the field of a prop, in order, in the place of the values
	 * from the API data. A prop whose type is not a union of literals, such as
	 * a preset or a number, gets a field from them.
	 */
	values?: { readonly [prop: string]: readonly Literal[] }
	/**
	 * More props that get a field. A string, a number, or a node, which takes
	 * text, gets a text field or a number field. Use it for a prop that a reader
	 * changes to see the result, such as a title or a `value`. `Part.prop` gives
	 * a field to a prop of a part, such as `TabContents.animate`.
	 */
	add?: readonly string[]
	/**
	 * The `min` and the `max` of the number field of a prop. Each value here
	 * replaces the value from the `@minimum` or the `@maximum` tag of the prop.
	 * Use it for a range that is not a limit of the component, such as a minimum
	 * that leaves a value to an example.
	 */
	ranges?: { readonly [prop: string]: Range }
}

/** The first value of a field: the value in the source, else the default. */
export function getStart(field: Field): Value | undefined {
	return field.start ?? field.default
}

/** Tells if a choice field has the option "None", which omits the prop. */
export function isUnsettable(field: ChoiceField): boolean {
	return field.default === undefined && !field.required
}

/** Tells if `a` and `b` are the same value. A value for each breakpoint is an object. */
function sameValue(a: Value | undefined, b: Value | undefined): boolean {
	return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Tells if `value` is a value of `field`. An omitted value is one for a free
 * field, and for a choice field that has the option "None"
 * ({@link isUnsettable}).
 */
function accepts(field: Field, value: Value | undefined): boolean {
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

/** The values of a number field that the steppers must reach: its default, its start, its `min`, and its `max`. */
function getGridValues(field: FreeField): number[] {
	return [field.default, field.start, field.min, field.max].filter(
		(value): value is number => typeof value === 'number',
	)
}

/** The count of the decimal places of `value`, also in exponent notation such as `1e-7`. */
function countDecimals(value: number): number {
	const [mantissa = '', exponent = '0'] = String(value).split('e')

	return Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent))
}

/**
 * Tells if each of `values` is a whole multiple of `step`. The steppers of a
 * number field add the step to the value, and round to the decimals of the
 * step. So the steppers cannot go back to a value off this grid. The check
 * scales each number to a whole number, so a float error, such as
 * `0.3 / 0.1`, does not fail it.
 */
function isOnGrid(values: readonly number[], step: number): boolean {
	const scale = 10 ** Math.max(countDecimals(step), ...values.map(countDecimals))

	const unit = Math.round(step * scale)

	return values.every((value) => Math.round(value * scale) % unit === 0)
}

/**
 * The most that a step larger than 1 moves a number field, as a part of its
 * start. Thus a duration of 1000 steps by 100.
 */
const MAX_STEP_PART = 1 / 5

/**
 * The step of a number field that starts at `start`. It is the largest of 100,
 * 50, 10, 5, 1, 0.5, and so on, whose grid holds each of `values`. A step
 * larger than 1 is at most {@link MAX_STEP_PART} of `start`. A default of 1.5
 * gets 0.5, so the steppers can go back to the default.
 */
function getGridStep(values: readonly number[], start: number): number {
	const whole = [100, 50, 10, 5].find(
		(step) => step <= Math.abs(start) * MAX_STEP_PART && isOnGrid(values, step),
	)

	if (whole !== undefined) return whole

	const decimals = Math.max(0, ...values.map(countDecimals))

	for (let place = 0; place < decimals; place++) {
		const step = 10 ** -place

		if (isOnGrid(values, step)) return step

		const half = 5 * 10 ** -(place + 1)

		if (isOnGrid(values, half)) return half
	}

	return 10 ** -decimals
}

/** A number field with the step of its grid ({@link getGridStep}). A text field takes no step. */
function withStep(field: FreeField): FreeField {
	if (field.kind !== 'number') return field

	return { ...field, step: getGridStep(getGridValues(field), Number(getStart(field) ?? 0)) }
}

/** The name of the prop that sets the first state of the prop `name`: `open` gives `defaultOpen`. */
function toDefaultName(name: string): string {
	return `default${capitalizeFirst(name)}`
}

/** A prop that can get a field, the component that it is a prop of, and whether `add` names it. */
type FieldProp = { prop: PropApi; component: string; isAdded: boolean }

/** The props of `component`. Throws when the barrel exports no such component. */
function readProps(api: BarrelApi, component: string): readonly PropApi[] {
	const props = api[component]?.props

	if (!props) {
		throw new Error(`docs: the barrel exports no component ${component} for the playground`)
	}

	return props
}

/**
 * The prop of a part that `path` names, such as `TabContents.animate`. Throws
 * when the part has no such prop, and when a prop of `props` has its name, so
 * that each field has one name.
 */
function readPartProp(api: BarrelApi, props: readonly PropApi[], path: string): FieldProp {
	const [component = '', name] = path.split('.')

	const prop = readProps(api, component).find((candidate) => candidate.name === name)

	if (!prop) throw new Error(`docs: the component ${component} has no prop ${name}`)

	if (props.some((candidate) => candidate.name === name)) {
		throw new Error(`docs: the prop ${name} of ${component} has the name of another field`)
	}

	return { prop, component, isAdded: true }
}

/** Throws for a name in the options of a page that is no prop of its component, so that no option stays after a prop goes. */
function assertNames(component: string, props: readonly PropApi[], names: readonly string[]): void {
	for (const name of names) {
		if (props.every((prop) => prop.name !== name)) {
			throw new Error(`docs: the component ${component} has no prop ${name}`)
		}
	}
}

/**
 * The choice field of a prop with `values`. Its default is the default of the
 * prop when it is one of the values. A default for each breakpoint, as a
 * responsive prop can have, is the first option of the field. A density step
 * with no default takes `step`, the step of the scope.
 */
function buildChoiceField(
	{ default: text, defaultValue }: PropApi,
	values: readonly Literal[],
	step: DensityStep,
): Omit<ChoiceField, keyof FieldBase> {
	const map = typeof defaultValue === 'object' ? defaultValue : undefined

	const tagged = map ?? values.find((value) => value === defaultValue)

	const fallback = tagged ?? (text === undefined && values.every(isDensityStep) ? step : undefined)

	return {
		kind: 'choice',
		values: map ? [map, ...values] : values,
		...(fallback !== undefined && { default: fallback }),
	}
}

/**
 * The free field of a prop, or `undefined` when it gets none. A number prop
 * with a number as its default is a setting of the component, such as `max`
 * or `duration`, so it gets a number field. A prop that the page adds gets a
 * text field or a number field by its type. A number field holds its value
 * between the `@minimum` and the `@maximum` tags of the prop, or the `range` of
 * the page.
 */
function buildFreeField(
	{ name, type, defaultValue, minimum, maximum }: PropApi,
	isAdded: boolean,
	range: Range | undefined,
): Omit<FreeField, keyof FieldBase> | undefined {
	if (!isAdded && (type !== 'number' || typeof defaultValue !== 'number')) return undefined

	if (type !== 'string' && type !== 'number' && type !== 'ReactNode') {
		throw new Error(`docs: the prop ${name} is a ${type}, and a field takes a string or a number`)
	}

	const isNumber = type === 'number'

	const isDefault = typeof defaultValue === (isNumber ? 'number' : 'string')

	return {
		kind: isNumber ? 'number' : 'text',
		...(isDefault && { default: defaultValue as string | number }),
		...(minimum !== undefined && { min: minimum }),
		...(maximum !== undefined && { max: maximum }),
		...range,
	}
}

/**
 * The field that `built` gives for a prop of `component`, with its slot and its
 * start in the source of the playground. Throws when the source has no such
 * element, computes the value, or gives a value that the field does not have.
 */
function placeField(
	built: Omit<ChoiceField, keyof FieldBase> | Omit<FreeField, keyof FieldBase>,
	{ prop: { name, media, required }, component }: FieldProp,
	{ values }: PlaygroundMeta,
): Field {
	const parameters = values[PARAMS] ?? {}

	// A playground that takes the prop as a parameter gives it to the element itself.
	const slot = Object.hasOwn(parameters, name) ? PARAMS : component

	const given = values[slot]

	if (!given) throw new Error(`docs: the playground has no element ${component}`)

	const start = given[name] ?? undefined

	const isParameter = slot === PARAMS

	if (given[name] === null && !isParameter) {
		throw new Error(`docs: the playground computes the prop ${name}, so a field cannot set it`)
	}

	const hasDefault = isParameter && start !== undefined

	const field = {
		...built,
		name,
		slot,
		...(start !== undefined && { start }),
		...((required || hasDefault) && { required: true }),
		...(media && { media }),
	} as Field

	if (!accepts(field, getStart(field))) {
		throw new Error(`docs: the playground gives the prop ${name} no value of its field`)
	}

	return field.kind === 'choice' ? field : withStep(field)
}

/**
 * The fields of a playground: one for each prop of its component whose type is
 * a union of literals or a number with a default, one for each prop that
 * `values` gives values, and one for each prop that the page adds. The default
 * of a field is the value that the component renders when the prop is
 * omitted, and the start of a field is the value in the source.
 *
 * A prop whose name starts with `default` sets the first state of the
 * component, so it gets a field only when `values` or `add` names it. A prop
 * with such a partner, such as `open` with `defaultOpen`, is a controlled
 * state, so it gets no field: a field for it would hold the instance at the
 * value of the field.
 *
 * @param step - The density step of the scope, the default of a density prop
 * with no default of its own.
 */
export function buildFields(
	api: BarrelApi,
	playground: PlaygroundMeta,
	{
		component = playground.component,
		omit = [],
		values: given = {},
		add = [],
		ranges = {},
	}: FieldOptions,
	step: DensityStep,
): Field[] {
	const props = readProps(api, component)

	const parts = add.filter((name) => name.includes('.'))

	const added = add.filter((name) => !name.includes('.'))

	assertNames(component, props, [...omit, ...Object.keys(given), ...added])

	const names = new Set(props.map(({ name }) => name))

	const hasField = ({ name, deprecated }: PropApi) =>
		deprecated === undefined &&
		!omit.includes(name) &&
		!names.has(toDefaultName(name)) &&
		(!name.startsWith('default') || Object.hasOwn(given, name) || added.includes(name))

	const fields = [
		...props
			.filter(hasField)
			.map((prop): FieldProp => ({ prop, component, isAdded: added.includes(prop.name) })),
		...parts.map((path) => readPartProp(api, props, path)),
	].flatMap((target): Field[] => {
		const { prop, isAdded } = target

		const values = given[prop.name] ?? prop.values

		const built = values
			? buildChoiceField(prop, values, step)
			: buildFreeField(prop, isAdded, ranges[prop.name])

		return built ? [placeField(built, target, playground)] : []
	})

	for (const name of Object.keys(ranges)) {
		if (!fields.some((field) => field.name === name && field.kind === 'number')) {
			throw new Error(`docs: the prop ${name} has a range but no number field`)
		}
	}

	return fields
}
