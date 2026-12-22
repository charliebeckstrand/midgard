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
import { humanize, isWord } from '../humanize.ts'
import { PARAMS, formatValue } from '../names.ts'
import { FIELDS_ATTRIBUTE } from '../picks-marks.ts'
import { useRenderedSearch } from '../use-rendered-search.ts'
import type { FrameOptions } from './example.tsx'
import { Frame, getMeta } from './example.tsx'
import { ExampleIsland } from './example-island.tsx'
import type { PickerOption } from './example-picker.tsx'
import { ExamplePicker, FieldLabel } from './example-picker.tsx'
import { printCode } from './example-playground-code.ts'
import type {
	ChoiceField,
	Edits,
	Field,
	FieldOptions,
	FreeField,
	Value,
	Values,
} from './example-playground-fields.ts'
import { buildFields, isUnsettable, resolveValues, toEdits } from './example-playground-fields.ts'
import { hasChanges, readPicks, replaceSearch } from './example-playground-search.ts'
import { RemountButton } from './example-remount.tsx'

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

	// An empty field of a required prop keeps the value of the source.
	const shown = field.default ?? (field.required ? field.start : undefined)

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

type PlaygroundProps = FrameOptions &
	FieldOptions & {
		/** The default export of the playground module. */
		of: ComponentType
		/** The API data of the barrel of the component. */
		api: BarrelApi
	}

/**
 * The playground of a page: the default export of its `playground.tsx`, with
 * a field for each prop of its component whose type is a union of literals.
 * A responsive prop gets a field of its values too, and a default for each
 * breakpoint, such as `{ initial: 'vertical', sm: 'horizontal' }`, is the
 * first option of the field. That option reads "Adaptive", and describes the
 * rule under its label.
 * A number prop with a number as its default, such as `max`, gets a number
 * field, and `add` names more props that get a text or a number field.
 * A prop with a `default` partner, such as `open` with `defaultOpen`, is a
 * controlled state and gets no field, because a field would hold the instance
 * at the value of the field. The playground file gives the first state with
 * the partner, such as a `defaultValue`.
 * The field of a prop with a `@media` tag shows only on the kind of device that
 * the tag names, because the prop has no effect on other devices.
 *
 * The playground file is a plain example, and "Show code" shows it. A literal in
 * the file is the start of its field: `<Heading level={2}>` starts the field at
 * 2. A playground that reads a value in more than one place takes it as a
 * parameter, such as `{ ratio = '1/1' }`, and the field sets the parameter.
 * The fields drive this one instance. A value that is not the start changes the
 * attribute in the instance and in the code. The address of the page holds each
 * value that the reader changes, as `?variant=outline`, so a link to that
 * address opens the playground in the same state. While a field is not at its
 * start, the line of the title has a Reset, which puts each field back.
 *
 * @example
 * import api from 'virtual:docs/api/components/button'
 * import ButtonPlayground from './playground.tsx'
 *
 * <ExamplePlayground of={ButtonPlayground} api={api} />
 */
export function ExamplePlayground(props: PlaygroundProps) {
	return (
		<ExampleIsland>
			<Playground {...props} />
		</ExampleIsland>
	)
}

/**
 * A playground with `edits` in the props of its elements. The docs plugin gives
 * the playground a parameter for the edits (`plugin/playground-source.ts`).
 */
export function PlaygroundInstance({ of, edits }: { of: ComponentType; edits: Edits }) {
	const Instance = of as ComponentType<Values & { __edits: Edits }>

	return <Instance {...edits[PARAMS]} __edits={edits} />
}

function Playground({
	of,
	api,
	component,
	omit,
	values: given,
	add,
	ranges,
	...options
}: PlaygroundProps) {
	const meta = getMeta(of)

	if (!meta.playground) throw new Error(`docs: ${meta.files[0]} is not a playground`)

	const step = useDensityStep()

	const fields = buildFields(
		api,
		meta.playground,
		{ component, omit, values: given, add, ranges },
		step,
	)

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

	const values = resolveValues(fields, picked)

	const starts = resolveValues(fields, {})

	const writePicks = (next: Values) => replaceSearch(fields, resolveValues(fields, next), starts)

	// Reset leaves with the last pick, so it gives its focus to the link of the
	// title before it. A text field would open the keyboard of a phone.
	// A tap on an iPhone leaves the focus in a field that the reader typed in,
	// and the blur of that field writes its pick. So the focus moves first.
	const reset = () => {
		focusFromInput(getTabbableElements(document.getElementById(meta.id))[0])

		setLocal({ key, picked: {} })

		writePicks({})
	}

	const edits = toEdits(fields, values)

	const intl = useIntl()

	return (
		<Frame
			meta={meta}
			print={(code) => printCode(code, edits)}
			{...options}
			// The critical CSS of a page holds the classes of its HTML with no picks.
			// Reset is thus in that HTML, hidden. Without it, the first paint of each
			// address with picks waits for the full stylesheet (`scripts/docs/picks.ts`).
			titleSuffix={
				<RemountButton
					kind="reset"
					hidden={!hasChanges(fields, values, starts)}
					onRemount={reset}
				/>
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
			<PlaygroundInstance of={of} edits={edits} />
		</Frame>
	)
}
