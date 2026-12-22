import type { ComponentType, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { Badge } from 'ui/badge'
import { cn } from 'ui/core'
import { useScrollRegion } from 'ui/hooks'
import { Input } from 'ui/input'
import { NumberInput } from 'ui/number-input'
import { useDensityStep } from 'ui/primitives/density'
import type { IntlShape, MessageDescriptor } from 'ui/primitives/intl'
import { defineMessage, defineMessages, useIntl } from 'ui/primitives/intl'
import { Flex } from 'ui/structure/flex'
import type { DensityStep } from '../../../core/density/steps.ts'
import { stepDown } from '../../../core/density/steps.ts'
import { focusFromInput } from '../../../primitives/focus/focus-from-input.ts'
import { omote } from '../../../recipes/kiso/index.ts'
import { SIZE_CLASSES } from '../../../utilities/responsive.ts'
import { getTabbableElements } from '../../../utilities/tabbable.ts'
import type { BarrelApi, Literal, Media } from '../../plugin/api.ts'
import type { ExampleCode } from '../../plugin/examples.ts'
import { humanize, isWord } from '../humanize.ts'
import { formatLiteral, formatValue } from '../names.ts'
import { FIELDS_ATTRIBUTE } from '../picks-marks.ts'
import { useRenderedSearch } from '../use-rendered-search.ts'
import type { FrameOptions } from './example.tsx'
import { ExampleFrame, getMeta } from './example.tsx'
import type { PickerOption } from './example-picker.tsx'
import { ExamplePicker, FieldLabel } from './example-picker.tsx'
import type { ChoiceField, Field, FreeField, Value, Values } from './example-playground-fields.ts'
import {
	buildFields,
	getGridValues,
	isOnGrid,
	readPlaygroundProps,
	withStep,
} from './example-playground-fields.ts'
import { hasChanges, readPicks, replaceSearch } from './example-playground-search.ts'
import { RemountButton } from './example-remount.tsx'

/** The props of the instance, from {@link buildProps}. */
type Props = { readonly [prop: string]: Value }

/** The value that each choice field starts at, from the `start` prop of {@link ExamplePlayground}. */
type Start = { readonly [prop: string]: Literal | undefined }

/** The `min`, the `max`, and the `step` of a number field, from the `ranges` prop of {@link ExamplePlayground}. */
type Range = Pick<FreeField, 'min' | 'max' | 'step'>

type Ranges = { readonly [prop: string]: Range | undefined }

// The key of the option of a field whose omitted state is no value. The key of
// a value is its JSON, and no JSON is the word `unset`.
const UNSET = 'unset'

const messages = defineMessages({
	props: {
		id: 'docs.playground.props',
		defaultMessage: 'Props',
		description:
			'The name of the row of fields above a playground. Each field sets one prop of the component: one of its inputs.',
	},
	on: {
		id: 'docs.playground.on',
		defaultMessage: 'On',
		description: 'The option of a field of a playground that sets a true or false prop to true.',
	},
	off: {
		id: 'docs.playground.off',
		defaultMessage: 'Off',
		description: 'The option of a field of a playground that sets a true or false prop to false.',
	},
	none: {
		id: 'docs.playground.none',
		defaultMessage: 'None',
		description:
			'The option of a field of a playground that leaves the prop unset, when an unset prop has no value.',
	},
	adaptive: {
		id: 'docs.playground.adaptive',
		defaultMessage: 'Adaptive',
		description:
			'The option of a field of a playground whose value changes with the width of the screen, such as vertical on a phone and horizontal from a tablet up.',
	},
	default: {
		id: 'docs.playground.default',
		defaultMessage: 'Default',
		description:
			'The badge next to the option of a field of a playground that the component uses when the prop is unset.',
	},
})

// A value of a responsive prop that holds from a size class, such as
// "Horizontal from medium".
const fromSizeClassMessage = defineMessage<{ value: string; sizeClass: string }>({
	id: 'docs.playground.fromSizeClass',
	defaultMessage: '{value} from {sizeClass}',
	description:
		'A value of a prop that holds from a screen width up, such as "Horizontal from medium". The size class is the name of a range of screen widths, such as "medium".',
})

// The name of each size class that starts above the smallest width, by its
// name in the code.
const SIZE_CLASS_NAMES: Readonly<Record<string, MessageDescriptor>> = defineMessages({
	medium: {
		id: 'docs.playground.sizeClass.medium',
		defaultMessage: 'medium',
		description:
			'The name of the medium range of screen widths, as in "Horizontal from medium". Write it in lowercase.',
	},
	expanded: {
		id: 'docs.playground.sizeClass.expanded',
		defaultMessage: 'expanded',
		description:
			'The name of the widest range of screen widths, as in "Horizontal from expanded". Write it in lowercase.',
	},
})

/**
 * A row of controls. Below the `sm` breakpoint, the row stays on one line, and
 * scrolls when the controls do not fit. While it overflows, the edge with more
 * controls behind it fades, and the row is a tab stop with the name `label`.
 * From `sm` up, the row wraps, so each control shows. A mouse wheel moves on
 * the vertical axis, and a row that scrolls on the horizontal axis can thus
 * hide controls from a desktop reader. A wrapped row does not overflow, so it
 * is not a tab stop. The row names its `fields` for the docs server, which
 * renders the picks of an address only for these names (`picks-marks.ts`).
 * A playground with no field has no row.
 */
function Rail({
	label,
	fields,
	children,
}: {
	label: string
	fields: readonly Field[]
	children: ReactNode
}) {
	const regionRef = useScrollRegion({ label })

	// An empty row still has the gap of the column under the title.
	if (fields.length === 0) return null

	return (
		<Flex
			ref={regionRef}
			gap="sm"
			className={cn('max-w-full whitespace-nowrap sm:flex-wrap', omote.rail)}
			{...{ [FIELDS_ATTRIBUTE]: fields.map(({ name }) => name).join(' ') }}
		>
			{children}
		</Flex>
	)
}

// The classes that hide a field on each device where its prop has no effect
// (`@media`). They are the media queries of `utilities/media-query.ts` in CSS,
// so the server markup is correct at the first paint. A phone field hides
// where `PHONE_QUERY` does not match: on a device with hover, or from the `sm`
// breakpoint up. A hover field hides where `NO_HOVER_QUERY` matches.
const MEDIA_CLASSES: { readonly [M in Media]: string } = {
	phone: 'sm:hidden [@media(hover:hover)]:hidden',
	hover: '[@media(hover:none)]:hidden',
}

/** The class that hides `field` where its prop has no effect, or `undefined` for a field of each device. */
function getMediaClass({ media }: Field): string | undefined {
	return media && MEDIA_CLASSES[media]
}

// The size class that starts at each breakpoint, such as `medium` at `sm`.
const SIZE_CLASS_AT: { readonly [bp: string]: string | undefined } = Object.fromEntries(
	Object.entries(SIZE_CLASSES).map(([size, bp]) => [bp, size]),
)

/**
 * The name of the size class that starts at the breakpoint `bp`, in the
 * language of `intl`, or the breakpoint where no size class starts.
 */
function formatSizeClass(intl: IntlShape, bp: string): string {
	const name = SIZE_CLASS_AT[bp]

	const message = name === undefined ? undefined : SIZE_CLASS_NAMES[name]

	return message ? intl.formatMessage(message) : (name ?? bp)
}

/**
 * The rule of a value for each breakpoint of a field. It names the size class
 * from which each value holds, such as "Vertical, Horizontal from medium".
 */
function formatRule(intl: IntlShape, value: Exclude<Value, Literal>): string {
	return Object.entries(value)
		.map(([bp, entry]) =>
			bp === 'initial'
				? formatLabel(intl, entry)
				: intl.formatMessage(fromSizeClassMessage, {
						value: formatLabel(intl, entry),
						sizeClass: formatSizeClass(intl, bp),
					}),
		)
		.join(', ')
}

/**
 * The label of a value of a field. A value for each breakpoint is "Adaptive",
 * and its option describes the rule ({@link formatRule}), so the field stays
 * as short as a field of one value. A word value reads as words
 * ({@link formatValue}), and a value with no word, such as `16/9`, reads as
 * written.
 */
function formatLabel(intl: IntlShape, value: Value): string {
	if (typeof value === 'object') return intl.formatMessage(messages.adaptive)

	if (typeof value === 'boolean') return intl.formatMessage(value ? messages.on : messages.off)

	return isWord(value) ? formatValue(value) : String(value)
}

/**
 * The first value of a field: the value that `start` gives it, else its
 * default, or the first value of a required prop with no default. Any other
 * field starts unset, as the component does when the omitted prop is no value.
 * A free field starts at its start.
 */
function getStart(field: Field, start: Start): Value | undefined {
	if (field.kind !== 'choice') return field.start

	if (Object.hasOwn(start, field.name)) return start[field.name]

	return field.default ?? (field.required ? field.values[0] : undefined)
}

/**
 * Throws unless each prop of `start` has a choice field among `fields`, and its
 * start is a value of that field. A start that no field takes would leave the
 * instance at its default, the opposite of what the page asks for.
 */
function assertStart(fields: readonly Field[], start: Start): void {
	for (const [name, value] of Object.entries(start)) {
		const field = fields.find((candidate) => candidate.name === name)

		if (field?.kind !== 'choice') {
			throw new Error(`docs: the prop ${name} has a start but no choice field`)
		}

		if (!accepts(field, value)) {
			throw new Error(`docs: the start of the prop ${name} is not a value of its field`)
		}
	}
}

/**
 * The fields, with the range that `ranges` gives each number field. Each value
 * of a range replaces the value from the tag of the prop. Throws for a range of
 * a prop with no number field, because no field would take the range. A range
 * with no step gives the field the step of the grid of its new values. A range
 * with a step must keep each value of the field on its grid: the default, the
 * start, the `min`, and the `max`. Otherwise it throws, because the steppers
 * could not go back to that value.
 */
function applyRanges(fields: readonly Field[], ranges: Ranges): readonly Field[] {
	for (const name of Object.keys(ranges)) {
		const field = fields.find((candidate) => candidate.name === name)

		if (field?.kind !== 'number') {
			throw new Error(`docs: the prop ${name} has a range but no number field`)
		}
	}

	return fields.map((field) => {
		const range = ranges[field.name]

		if (field.kind !== 'number' || !range) return field

		const ranged = { ...field, ...range }

		// A range with no step takes the step of the grid of its new values.
		if (range.step === undefined) return withStep(ranged)

		if (!isOnGrid(getGridValues(ranged), range.step)) {
			throw new Error(
				`docs: the prop ${field.name} has a value off the grid of its step ${range.step}`,
			)
		}

		return ranged
	})
}

/** Tells if a choice field has the option "None", which omits the prop. */
function isUnsettable(field: ChoiceField): boolean {
	return field.default === undefined && !field.required
}

/**
 * Tells if `value` is a value of `field`. An omitted value is one for a free
 * field, and for a choice field that has the option "None": the field of an
 * optional prop with no default.
 */
function accepts(field: Field, value: Value | undefined): boolean {
	if (field.kind !== 'choice') {
		return value === undefined || typeof value === (field.kind === 'number' ? 'number' : 'string')
	}

	if (value === undefined) return isUnsettable(field)

	const key = JSON.stringify(value)

	return field.values.some((option) => JSON.stringify(option) === key)
}

/**
 * The value of each field: the value that the reader picked, when it is a
 * value of the field, else the start of the field.
 */
function resolveValues(fields: readonly Field[], picked: Values, start: Start): Values {
	return Object.fromEntries(
		fields.map((field) => [
			field.name,
			Object.hasOwn(picked, field.name) && accepts(field, picked[field.name])
				? picked[field.name]
				: getStart(field, start),
		]),
	)
}

/**
 * A prop as a JSX attribute. A string with a quote or an ampersand in it goes
 * in braces, and so does a value for each breakpoint. JSX reads a character
 * reference, such as `&amp;`, in a quoted string, so the code would not give
 * the string of the instance.
 */
function attribute(name: string, value: Value): string {
	if (typeof value === 'object') {
		const entries = Object.entries(value).map(
			([bp, entry]) => `${/^\d/.test(bp) ? `'${bp}'` : bp}: ${formatLiteral(entry)}`,
		)

		return `${name}={{ ${entries.join(', ')} }}`
	}

	if (value === true) return name

	if (typeof value !== 'string') return `${name}={${value}}`

	return /["&]/.test(value) ? `${name}={${JSON.stringify(value)}}` : `${name}="${value}"`
}

/**
 * The code of a playground: its file, with an attribute for each of `props`
 * in the place of the spread, or in the place of the attribute of its part.
 */
export function printCode({ code, spread, parts = {} }: ExampleCode, props: Props) {
	if (!spread) return code

	const entries = Object.entries(props)

	const toSlot = (name: string) => (Object.hasOwn(parts, name) ? parts[name] : spread)

	// The last place goes first, so an insert does not move a place before it.
	// Of two places at one index, the later place in the source goes first, so
	// the code keeps the order of the source.
	const slots = [spread, ...Object.values(parts)].toSorted(
		(a, b) => b.index - a.index || b.order - a.order,
	)

	return slots.reduce((printed, slot) => {
		const attributes = entries
			.filter(([name]) => toSlot(name) === slot)
			.map(([name, value]) => slot.separator + attribute(name, value))

		return printed.slice(0, slot.index) + attributes.join('') + printed.slice(slot.index)
	}, code)
}

/**
 * The value of a field that is empty: the start of a free field of a required
 * prop, else no value.
 */
function getEmptyValue(field: Field): Value | undefined {
	return field.kind !== 'choice' && field.required ? field.start : undefined
}

/**
 * The props of the instance: each value that is not the default, so the
 * instance renders the code that "Show code" shows.
 */
function buildProps(fields: readonly Field[], values: Values): Props {
	return Object.fromEntries(
		fields.flatMap((field) => {
			const { name, default: fallback } = field

			const value = values[name] ?? getEmptyValue(field)

			return value === undefined || value === fallback ? [] : [[name, value] as const]
		}),
	)
}

/**
 * A text field or a number field. An empty field omits the prop, and its
 * placeholder shows the default. An empty field of a required prop gives the
 * instance its start, and its placeholder shows the start.
 *
 * `onValueChange` tells if the reader typed the change: a change while the
 * field has the focus. A change with no focus, such as a click on a stepper of
 * a number field or the clamp of the field when it loses the focus, is not
 * typed.
 */
function FreePicker({
	field,
	value,
	onValueChange,
	onBlur,
}: {
	field: FreeField
	value: Value | undefined
	onValueChange: (value: Value | undefined, typed: boolean) => void
	onBlur: () => void
}) {
	const label = humanize(field.name)

	const shown = field.default ?? getEmptyValue(field)

	const placeholder = shown === undefined ? undefined : String(shown)

	// The steppers of a number field take no focus, and a number field clamps
	// its value after its blur, so the focus of the field tells if the reader
	// typed a change.
	const focused = useRef(false)

	const handleFocus = () => {
		focused.current = true
	}

	const handleBlur = () => {
		focused.current = false

		onBlur()
	}

	if (field.kind === 'number') {
		return (
			<NumberInput
				aria-label={label}
				prefix={<FieldLabel label={label} />}
				placeholder={placeholder}
				min={field.min}
				max={field.max}
				step={field.step}
				className={getMediaClass(field)}
				value={typeof value === 'number' ? value : null}
				onValueChange={(next) => onValueChange(next ?? undefined, focused.current)}
				onFocus={handleFocus}
				onBlur={handleBlur}
			/>
		)
	}

	return (
		<Input
			aria-label={label}
			prefix={<FieldLabel label={label} />}
			placeholder={placeholder}
			className={cn('w-56 shrink-0', getMediaClass(field))}
			value={typeof value === 'string' ? value : ''}
			onChange={(event) =>
				onValueChange(event.target.value === '' ? undefined : event.target.value, focused.current)
			}
			onFocus={handleFocus}
			onBlur={handleBlur}
		/>
	)
}

function FieldPicker({
	field,
	step,
	value,
	onValueChange,
}: {
	field: ChoiceField
	/** The step of the page. The badge is one step below it. */
	step: DensityStep
	value: Value | undefined
	onValueChange: (value: Value | undefined) => void
}) {
	const intl = useIntl()

	const name = humanize(field.name)

	// The option of the omitted prop has a "Default" badge. When the omitted
	// prop is no value, such as an Alert with no severity, that option is
	// "None". A required prop cannot be omitted.
	const unset = isUnsettable(field)

	const badge = (
		<Badge size={stepDown(step)} variant="soft" color="blue">
			{intl.formatMessage(messages.default)}
		</Badge>
	)

	const options: PickerOption[] = [
		...(unset ? [{ key: UNSET, label: intl.formatMessage(messages.none), suffix: badge }] : []),
		...field.values.map((option) => ({
			key: JSON.stringify(option),
			label: formatLabel(intl, option),
			// A value with no word, such as `16/9`, shows as written, so it is code.
			code: typeof option === 'string' && !isWord(option),
			// The option of a value for each breakpoint describes its rule under the label.
			description: typeof option === 'object' ? formatRule(intl, option) : undefined,
			suffix: option === field.default && badge,
		})),
	]

	return (
		<ExamplePicker
			label={name}
			options={options}
			value={value === undefined ? UNSET : JSON.stringify(value)}
			className={getMediaClass(field)}
			onValueChange={(key) =>
				onValueChange(field.values.find((option) => JSON.stringify(option) === key))
			}
		/>
	)
}

/**
 * The playground of a page: the default export of its `playground.tsx`, with
 * a field for each prop of its component whose type is a union of literals.
 * A responsive prop gets a field of its values too, and a default for each
 * breakpoint, such as `{ initial: 'vertical', sm: 'horizontal' }`, is the
 * first option of the field. That option reads "Adaptive", and describes the
 * rule under its label.
 * A number prop with a number as its default, such as `max`, gets a number
 * field, and `free` names more props that get a text or a number field.
 * A prop with a `default` partner, such as `open` with `defaultOpen`, is a
 * controlled state and gets no field, because a field would hold the instance
 * at the value of the field. The playground file gives the first state with
 * the partner, such as a `defaultValue`.
 * `start` gives a choice field a first value that is not its default, so the
 * instance can open in a state that shows the prop, such as a Flex with a gap.
 * `ranges` gives a number field a `min`, a `max`, or a `step` that suits the
 * page, such as a step of 100 for a delay in milliseconds.
 * The fields drive this one instance. "Show code" shows the file with the values
 * that are not the defaults as attributes. The address of the page holds each
 * value that the reader changes, as `?variant=outline`, so a link to that
 * address opens the playground in the same state. While a field is not at its
 * start, the line of the title has a Reset, which puts each field back.
 * A playground can take a prop of a part out of its props and give it to the
 * part, as `{ animate, ...props }` gives `<TabContents animate={animate}>`.
 * The field of that prop comes from the API data of the part, and "Show code"
 * shows its value on the part. The field of a prop with a
 * `@media` tag shows only on the kind of device that the tag names, because
 * the prop has no effect on other devices.
 *
 * @example
 * import api from 'virtual:docs/api/components/button'
 * import ButtonPlayground from './playground.tsx'
 *
 * <ExamplePlayground of={ButtonPlayground} api={api} />
 */
export function ExamplePlayground<P extends object>({
	of,
	api,
	omit = [],
	values: given = {},
	free = {},
	start = {},
	ranges = {},
	...options
}: FrameOptions & {
	/**
	 * The default export of the playground module. It types its props as the
	 * props of its component and of the prop of each part, and the fields give
	 * them from the API data.
	 */
	of: ComponentType<P>
	/** The API data of the barrel of the component. */
	api: BarrelApi
	/** The props that get no field. */
	omit?: readonly (keyof P & string)[]
	/**
	 * The values of the field of a prop, in order, in the place of the values
	 * from the API data. A prop whose type is not a union of literals, such as
	 * a preset or a number, gets a field from them.
	 */
	values?: { readonly [K in keyof P & string]?: readonly Literal[] }
	/**
	 * The props that get a text field or a number field, by their type: a
	 * string, a number, or a node, which takes text. Use it for a prop that a
	 * reader changes to see the result, such as a title or a `value`. Each
	 * field starts at the value here, and an empty string starts it empty. Give
	 * the start here and not in the playground file, so "Show code" shows it.
	 */
	free?: { readonly [K in keyof P & string]?: string | number }
	/**
	 * The value that the choice field of a prop starts at, in the place of its
	 * default. Each start is a value of the field. Give the start here and not
	 * in the playground file, so the field shows the state of the instance, and
	 * "Show code" shows the start as an attribute.
	 */
	start?: { readonly [K in keyof P & string]?: Literal }
	/**
	 * The `min`, the `max`, and the `step` of the number field of a prop. Each
	 * value here replaces the value from the `@minimum` or the `@maximum` tag of
	 * the prop. Use it for a range that is not a limit of the component, such as
	 * a step of 100 for a delay, or a minimum that leaves a value to an example.
	 * A step keeps the default, the start, the `min`, and the `max` of the field
	 * on its grid.
	 */
	ranges?: { readonly [K in keyof P & string]?: Range }
}) {
	const meta = getMeta(of)

	// The fields give each prop from the API data of the component or of a
	// part, so the values are props of the playground.
	const Instance = of as ComponentType<Props>

	const step = useDensityStep()

	const fields = applyRanges(
		buildFields(readPlaygroundProps(api, meta.component, meta.parts), omit, given, free, step),
		ranges,
	)

	assertStart(fields, start)

	// The address holds the picks (`example-playground-search.ts`). The docs
	// server renders them, so the first paint shows them. On a host that serves
	// the build as it is, the hydration render gives each field its start. The
	// picks then show in the next render (`useRenderedSearch`).
	// A pick goes in state for the entry of the history that shows, so the
	// field shows each key at once. A navigation of the router, such as Back
	// or a link to this page, shows another entry, with a key of its own, so
	// the fields then read the address of that entry. A pick replaces the
	// address with no navigation, so the router keeps the old search of the
	// entry, and the fields read the address of the window.
	const { key } = useLocation()

	const search = useRenderedSearch()

	const [local, setLocal] = useState<{ key: string; picked: Values }>()

	const picked = local?.key === key ? local.picked : readPicks(fields, new URLSearchParams(search))

	const values = resolveValues(fields, picked, start)

	const starts = resolveValues(fields, {}, start)

	const writePicks = (next: Values) =>
		replaceSearch(fields, resolveValues(fields, next, start), starts)

	// Reset leaves with the last pick, so it gives its focus to the link of the
	// title before it. A text field would open the keyboard of a phone.
	const reset = () => {
		setLocal({ key, picked: {} })

		writePicks({})

		focusFromInput(getTabbableElements(document.getElementById(meta.id))[0])
	}

	const props = buildProps(fields, values)

	const intl = useIntl()

	return (
		<ExampleFrame
			meta={meta}
			print={(code) => printCode(code, props)}
			{...options}
			titleSuffix={
				hasChanges(fields, values, starts) && <RemountButton kind="reset" onRemount={reset} />
			}
			actions={
				<Rail label={intl.formatMessage(messages.props)} fields={fields}>
					{fields.map((field) => {
						// A browser limits the count of address changes in a short
						// time, so a change that the reader types writes the address when
						// the field loses the focus, not at each key. Each other change,
						// such as a choice, writes it at once.
						const handleValueChange = (value: Value | undefined, typed = false) => {
							const next = { ...picked, [field.name]: value }

							setLocal({ key, picked: next })

							if (!typed) writePicks(next)
						}

						return field.kind === 'choice' ? (
							<FieldPicker
								key={field.name}
								field={field}
								step={step}
								value={values[field.name]}
								onValueChange={handleValueChange}
							/>
						) : (
							<FreePicker
								key={field.name}
								field={field}
								value={values[field.name]}
								onValueChange={handleValueChange}
								onBlur={() => writePicks(picked)}
							/>
						)
					})}
				</Rail>
			}
		>
			<Instance {...props} />
		</ExampleFrame>
	)
}
