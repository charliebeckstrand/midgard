import type { DensityStep } from '../../../core/density/steps.ts'
import { isDensityStep } from '../../../core/density/steps.ts'
import { capitalizeFirst } from '../../../utilities/capitalize-first.ts'
import type { BarrelApi, DefaultValue, Literal, Media, PropApi } from '../../plugin/api.ts'

// The fields of a playground, from the API data of its component and of its
// parts. The playground renders them (`example-playground.tsx`).

/**
 * The value of a field: a literal, or a value for each breakpoint, which only
 * the default of a responsive prop is.
 */
export type Value = DefaultValue

/** A value for each field, by the name of its prop. An omitted value leaves the prop unset. */
export type Values = { readonly [prop: string]: Value | undefined }

/** A field that picks one value of a union of literals. */
export type ChoiceField = {
	kind: 'choice'
	name: string
	values: readonly Value[]
	default?: Value
	required?: true
	/** The one kind of device on which the prop has an effect, from its `@media` tag. */
	media?: Media
}

/** A field that takes any text or any number. */
export type FreeField = {
	kind: 'text' | 'number'
	name: string
	default?: string | number
	/** The value that the field starts at. A field with none starts empty. */
	start?: string | number
	/**
	 * The prop is required, so the instance needs a value at each render. An
	 * empty field gives the instance its start.
	 */
	required?: true
	/** The lowest value of a number field, from the `@minimum` tag of the prop. */
	min?: number
	/** The highest value of a number field, from the `@maximum` tag of the prop. */
	max?: number
	/**
	 * The step of a number field. No tag gives it. It comes from the values of
	 * the field ({@link getGridStep}). The `ranges` of a playground can replace it.
	 */
	step?: number
	/** See {@link ChoiceField.media}. */
	media?: Media
}

/** The props that get a free field, with the value that each field starts at. */
export type Free = { readonly [prop: string]: string | number | undefined }

export type Field = ChoiceField | FreeField

/** The default of a free field: the default of the prop, when it is a value of the kind of the field. */
function resolveFreeDefault(
	kind: FreeField['kind'],
	value: DefaultValue | undefined,
): string | number | undefined {
	if (kind === 'number') return typeof value === 'number' ? value : undefined

	return typeof value === 'string' ? value : undefined
}

/** The values of a number field that the steppers must reach: its default, its start, its `min`, and its `max`. */
export function getGridValues(field: FreeField): number[] {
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
export function isOnGrid(values: readonly number[], step: number): boolean {
	const scale = 10 ** Math.max(countDecimals(step), ...values.map(countDecimals))

	const unit = Math.round(step * scale)

	return values.every((value) => Math.round(value * scale) % unit === 0)
}

/**
 * The most that one step moves a number field, as a part of the value that it
 * starts at. Thus a duration of 1000 steps by 100, and a count of 5 by 1.
 */
const MAX_STEP_PART = 1 / 5

/**
 * The step of a number field that starts at `start`: the largest of 100, 50,
 * 10, 5, 1, 0.5, 0.1, and so on, whose grid holds each of `values`. A step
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

/** The `min` and the `max` of a number field: the `@minimum` and the `@maximum` tags of its prop. */
function getRange({ minimum, maximum }: PropApi): Pick<FreeField, 'min' | 'max'> {
	return {
		...(minimum !== undefined && { min: minimum }),
		...(maximum !== undefined && { max: maximum }),
	}
}

/**
 * The free field of a prop, or `undefined` when it gets none. A number prop
 * with a number as its default is a setting of the component, such as `max`
 * or `duration`, so it gets a number field. A number field holds its value
 * between the `@minimum` and the `@maximum` tags of the prop. It steps on a
 * grid that holds its default, its start, and these limits. A prop that `free`
 * names gets a text field or a number field by its type, and starts at the
 * value that `free` gives.
 */
function buildFreeField(prop: PropApi, free: Free): FreeField | undefined {
	const { name, type, defaultValue, required } = prop

	const range = getRange(prop)

	if (Object.hasOwn(free, name)) {
		if (type !== 'string' && type !== 'number' && type !== 'ReactNode') {
			throw new Error(
				`docs: the prop ${name} is a ${type}, and a free field takes a string or a number`,
			)
		}

		const kind = type === 'number' ? 'number' : 'text'

		const fallback = resolveFreeDefault(kind, defaultValue)

		// An empty string starts the field empty, which omits the prop.
		const start = free[name] === '' ? undefined : free[name]

		return withStep({
			kind,
			name,
			...(fallback !== undefined && { default: fallback }),
			...(start !== undefined && { start }),
			...(required && { required }),
			...range,
		})
	}

	if (type !== 'number') return undefined

	const fallback = resolveFreeDefault('number', defaultValue)

	return fallback === undefined
		? undefined
		: withStep({ kind: 'number', name, default: fallback, start: fallback, ...range })
}

/** A number field with the step of its grid ({@link getGridStep}). A text field takes no step. */
export function withStep(field: FreeField): FreeField {
	if (field.kind !== 'number') return field

	return { ...field, step: getGridStep(getGridValues(field), Number(field.start ?? 0)) }
}

/**
 * The props that the fields of a playground set: the props of `component`,
 * then each prop of a part that `parts` names, from the component of the part.
 * Throws when the barrel exports no such component, or a part has no such
 * prop. A prop of a part has no name of a prop of `component`, so that each
 * field has one name. It sets no first state, and has no `default` partner,
 * because the fields read each partner from the props of `component`.
 */
export function readPlaygroundProps(
	api: BarrelApi,
	component: string | undefined,
	parts: { readonly [prop: string]: string } = {},
): PropApi[] {
	const props = component === undefined ? undefined : api[component]?.props

	if (!props) {
		throw new Error(`docs: the barrel exports no component ${component} for the playground`)
	}

	const partProps = Object.entries(parts).map(([name, part]) => {
		const prop = api[part]?.props.find((candidate) => candidate.name === name)

		if (!prop) {
			throw new Error(`docs: the barrel exports no component ${part} with the prop ${name}`)
		}

		const partner = toDefaultName(name)

		const clash =
			props.some((candidate) => candidate.name === name) ||
			name.startsWith('default') ||
			api[part]?.props.some((candidate) => candidate.name === partner)

		if (clash) {
			throw new Error(
				`docs: the prop ${name} of ${part} cannot get a field of its own, because ${component} has a prop of that name or ${part} has its default partner`,
			)
		}

		return prop
	})

	return [...props, ...partProps]
}

/** The name of the prop that sets the first state of the prop `name`: `open` gives `defaultOpen`. */
function toDefaultName(name: string): string {
	return `default${capitalizeFirst(name)}`
}

/**
 * A field for each prop whose type is a union of literals, and for each prop
 * that `given` gives values. The default of a field is the value that the
 * component renders when the prop is omitted. A density step with no tag
 * takes the step of the scope, which is `step`. A prop of another type can
 * get a free field ({@link buildFreeField}). A field keeps the `media` of its
 * prop. A prop whose name starts with `default` sets the first state of the
 * component, so it gets a field only when `given` or `free` names it. A prop
 * with such a partner, such as `open` with `defaultOpen`, is a controlled
 * state, so it gets no field: a field for it would hold the instance at the
 * value of the field.
 */
export function buildFields(
	props: readonly PropApi[],
	omit: readonly string[],
	given: { readonly [prop: string]: readonly Literal[] | undefined },
	free: Free,
	step: DensityStep,
): Field[] {
	const names = new Set(props.map(({ name }) => name))

	return props.flatMap((prop): Field[] => {
		const { name, deprecated } = prop

		if (deprecated !== undefined || omit.includes(name)) return []

		if (names.has(toDefaultName(name))) return []

		if (name.startsWith('default') && !Object.hasOwn(given, name) && !Object.hasOwn(free, name)) {
			return []
		}

		const values = given[name] ?? prop.values

		const field = values ? buildChoiceField(prop, values, step) : buildFreeField(prop, free)

		if (!field) return []

		return [prop.media ? { ...field, media: prop.media } : field]
	})
}

/**
 * The choice field of a prop with `values`. Its default is the default of the
 * prop when it is one of the values. A default for each breakpoint, as a
 * responsive prop can have, is the first option of the field.
 */
function buildChoiceField(
	prop: PropApi,
	values: readonly Literal[],
	step: DensityStep,
): ChoiceField {
	const { name, default: text, defaultValue, required } = prop

	const map = typeof defaultValue === 'object' ? defaultValue : undefined

	const tagged = map ?? values.find((value) => value === defaultValue)

	const fallback = tagged ?? (text === undefined && values.every(isDensityStep) ? step : undefined)

	return {
		kind: 'choice',
		name,
		values: map ? [map, ...values] : values,
		...(fallback !== undefined && { default: fallback }),
		...(required && { required }),
	}
}
