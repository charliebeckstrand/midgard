import { isDensityStep } from '../../core/density/steps.ts'
import { capitalizeFirst } from '../../utilities/capitalize-first.ts'
import type {
	ChoiceField,
	Field,
	FieldBase,
	FreeField,
} from '../kit/example/example-playground-fields.ts'
import { accepts, getStart } from '../kit/example/example-playground-fields.ts'
import { PARAMS } from '../kit/names.ts'
import type { BarrelApi, Literal, PropApi } from './api.ts'
import type { FieldOptions, FieldRange } from './page-source.ts'
import type { PlaygroundSource } from './playground-source.ts'

// The fields of a playground, from the API data of its component and of its
// parts, and from the values in its source. The browser gets the fields, and
// renders them (`kit/example/example-playground.tsx`).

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
 * responsive prop can have, is the first option of the field. The default of a
 * density step with no default is the step of the scope, which only the page
 * knows, so the field is `scoped`.
 */
function buildChoiceField(
	{ default: text, defaultValue }: PropApi,
	values: readonly Literal[],
): Omit<ChoiceField, keyof FieldBase> {
	const map = typeof defaultValue === 'object' ? defaultValue : undefined

	const tagged = map ?? values.find((value) => value === defaultValue)

	const scoped = tagged === undefined && text === undefined && values.every(isDensityStep)

	return {
		kind: 'choice',
		values: map ? [map, ...values] : values,
		...(tagged !== undefined && { default: tagged }),
		...(scoped && { scoped }),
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
	range: FieldRange | undefined,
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
	{ values }: PlaygroundSource,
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
 */
export function buildFields(
	api: BarrelApi,
	playground: PlaygroundSource,
	{
		component = playground.component,
		omit = [],
		values: given = {},
		add = [],
		ranges = {},
	}: FieldOptions = {},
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
			? buildChoiceField(prop, values)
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
