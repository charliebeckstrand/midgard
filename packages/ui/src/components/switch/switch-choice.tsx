'use client'

import type { ComponentProps, MouseEvent, ReactNode } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import { useFormValue } from '../../primitives/form/use-form-value'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { Mark, MarkScope } from '../../primitives/mark'
import { k, type SwitchVariants, type scale } from '../../recipes/kata/switch'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useSwitchDrag } from './use-switch-drag'

const messages = defineMessages({
	off: {
		id: 'ui.switchChoice.off',
		defaultMessage: 'Off',
		description:
			'The name of the middle position of a three-way switch, where neither of its two options is on.',
	},
})

/** One option of a {@link SwitchChoice}: the `value` it sets, and the `label` beside the track. */
export type SwitchChoiceOption<T extends string = string> = {
	value: T
	/** The text beside the track. It also names the radio of the option. */
	label: ReactNode
}

/** Props for {@link SwitchChoice}: the two `options`, the controllable value triad, the recipe `color`, the `size` step, and `<div>` attributes. */
export type SwitchChoiceProps<T extends string = string> = Pick<SwitchVariants, 'color'> & {
	/** The two options: the first at the inline start of the track, the second at the end. */
	options: readonly [SwitchChoiceOption<T>, SwitchChoiceOption<T>]
	/** Controlled value. `undefined` leaves the switch uncontrolled; `null` keeps it controlled and off (CONVENTIONS §7.3). */
	value?: T | null
	/** Initial value when uncontrolled and not form-bound. Omit it to start off. */
	defaultValue?: T
	/** Fires when the position changes, with the value of the option, or `null` once the switch goes off. */
	onValueChange?: (value: T | null) => void
	/**
	 * Binds the value to the enclosing Form field of this name (CONVENTIONS §7.2).
	 * It is not the native grouping name. The radios group under an id of their
	 * own, so two switches bound to different fields never merge into one group.
	 */
	name?: string
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the switch a density scope.
	 */
	size?: ScaleStep<typeof scale.choice>
	/**
	 * Keeps the position. A click, a Space press, or an arrow key does not move
	 * the thumb, and `onValueChange` does not fire. The group sets
	 * `aria-readonly`. Each radio and each option text set `data-readonly`, so
	 * they show the default cursor. When omitted, it takes the value of an enclosing
	 * `<Control>` or `<Field>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Disables the switch.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	disabled?: boolean
	/**
	 * Marks the switch as required: the group sets `aria-required`. The off
	 * position is not a value, so a required switch asks for one of the two
	 * options.
	 * @defaultValue `false`, or the state of the enclosing Control or Field.
	 */
	required?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * The accessible name of the middle position.
	 * @defaultValue `'Off'`, in the language of the reader.
	 */
	offLabel?: string
	/**
	 * Whether the thumb moves: it travels to the next position, and from the
	 * pointer to its position after a drag. Set `false` to paint it at its
	 * position with no motion. Under reduced motion, or with the Mark motion
	 * setting `'reduced'` of `AppearanceProvider`, it fades to its position and
	 * does not travel. With the setting `'none'`, it never moves.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
} & Omit<ComponentProps<'div'>, 'defaultValue' | 'onChange' | 'children'>

/** The position of the thumb: the first option, off, or the second option. @internal */
type Position = 'start' | 'center' | 'end'

/** The positions in the order of the track, from the inline start. */
const POSITIONS: readonly Position[] = ['start', 'center', 'end']

/**
 * A three-way switch: an off position in the middle, and an option at each
 * side of the track. Use it where a {@link Switch} turns one thing on, and the
 * thing has two kinds, such as a freight mode of LTL or TL.
 *
 * It is a `role="radiogroup"` over three native radios in the order of the
 * track: the first option, off, and the second option. The arrow keys, the
 * focus, and the announced position therefore come from the platform, as on
 * {@link Rating}. The arrow keys move the thumb one position at a time. A click
 * on an option label or on a third of the track sets that position. A click on
 * the option that is on turns the switch off, and an arrow key reaches off from
 * either option.
 *
 * The thumb is a `Mark` at the stop of the position. A press on the track that
 * moves more across the track than along the block axis drags the thumb, in
 * either direction, and the release sets the position that the thumb is
 * nearest to. A press that moves less is a click, and a swipe along the block
 * axis scrolls the page. In a box that scrolls sideways, a finger drags only
 * from the thumb, so a sideways swipe off the thumb scrolls the box.
 *
 * Binds to an enclosing Form field by `name`. An uncontrolled switch goes back
 * to `defaultValue` on a native form reset, and `onValueChange` reports it.
 * Resolves `id` / `disabled` / `readOnly` / `required` / `invalid` from an
 * enclosing `<Control>` or `<Field>`. A `<Label as="span">` in the Field names the group
 * through `aria-labelledby`. A consumer `aria-labelledby` merges after that
 * label, and it wins over `aria-label`. The track takes the step of the
 * nearest density scope.
 */
export function SwitchChoice<T extends string = string>({
	options,
	value,
	defaultValue,
	onValueChange,
	name,
	size,
	color,
	readOnly,
	disabled,
	required,
	invalid,
	offLabel,
	animate = true,
	id,
	className,
	onBlur,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: SwitchChoiceProps<T>) {
	const intl = useIntl()

	const {
		value: current,
		resetRef,
		setValue,
		setTouched,
		invalid: boundInvalid,
	} = useFormValue<T>(name, { value, defaultValue, onValueChange })

	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		readOnly: resolvedReadOnly,
		required: resolvedRequired,
		// The root is a group, so a `<label for>` cannot name it. A Label
		// registered on the enclosing Field names the group, and an explicit
		// `aria-labelledby` merges after it, as on Rating.
		'aria-labelledby': labelledBy,
		'aria-describedby': describedBy,
		validation,
	} = useControlProps({
		id,
		disabled,
		readOnly,
		required,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		labelable: false,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	// The id of the group, and the native grouping name of its radios. It is the
	// switch's own, and never the bound field's, as on Rating.
	const scope = useControlScope(name, resolvedId)

	const [start, end] = options

	const selected = current ?? null

	let position: Position = 'center'

	if (selected === start.value) position = 'start'
	else if (selected === end.value) position = 'end'

	const live = !resolvedReadOnly && !resolvedDisabled

	function commit(next: T | null) {
		if (!live) return

		setValue(next)

		setTouched()
	}

	const values: readonly (T | null)[] = [start.value, null, end.value]

	const { markRef, markKey, swipe, hostProps } = useSwitchDrag({
		stop: POSITIONS.indexOf(position),
		stops: POSITIONS.length,
		live,
		onDrop: (stop) => {
			const next = values[stop] ?? null

			if (next !== selected) commit(next)
		},
	})

	// A click on the option that is on turns the switch off. The click is
	// canceled, so the radio keeps its state and fires no change that sets the
	// same option again.
	function handleClick(event: MouseEvent<HTMLInputElement>, option: T | null) {
		if (option === null || option !== selected) return

		event.preventDefault()

		commit(null)
	}

	/** The `<label>` over the native radio of one position: one third of the track. */
	function zone(at: Position, option: T | null, label?: string) {
		return (
			<label
				key={at}
				data-slot="switch-choice-zone"
				data-grip={dataAttr(position === at)}
				className={k({ grip: live && position === at }).choice.zone}
			>
				<input
					// The off radio carries the reset, because it renders in each state.
					ref={option === null ? resetRef : undefined}
					type="radio"
					data-slot="switch-choice-input"
					id={scope.sub(at)}
					name={scope.id}
					value={option ?? ''}
					checked={selected === option}
					disabled={resolvedDisabled}
					data-readonly={dataAttr(resolvedReadOnly)}
					aria-label={label}
					{...validation}
					className={k().input}
					onChange={() => commit(option)}
					onClick={(event) => handleClick(event, option)}
				/>
			</label>
		)
	}

	/** The text of one option beside the track. It names the radio of the option. */
	function caption(at: Position, option: SwitchChoiceOption<T>) {
		return (
			<label
				htmlFor={scope.sub(at)}
				data-slot="switch-choice-label"
				data-checked={dataAttr(position === at)}
				data-disabled={dataAttr(resolvedDisabled)}
				data-readonly={dataAttr(resolvedReadOnly)}
				className={k().choice.label}
			>
				{option.label}
			</label>
		)
	}

	// The touched mark keeps the state of the field true, so a consumer `onBlur`
	// does not switch it off (CONVENTIONS §3.9).
	const handleBlur = composeEventHandlers(onBlur, () => setTouched(), {
		checkForDefaultPrevented: false,
	})

	// A `<fieldset>` would impose form-field semantics and a min-content box on
	// this inline row, so the grouping is a named `role="radiogroup"`, as on
	// RadioGroup and Rating.
	return (
		<div
			// Consumer props spread first; the radiogroup role, the naming, and the
			// read-only state after them take precedence.
			{...props}
			id={scope.id}
			data-slot="switch-choice"
			data-density={size}
			data-disabled={dataAttr(resolvedDisabled)}
			role="radiogroup"
			aria-label={labelledBy ? undefined : ariaLabel}
			aria-labelledby={labelledBy}
			aria-describedby={describedBy}
			aria-readonly={ariaAttr(resolvedReadOnly)}
			aria-required={ariaAttr(resolvedRequired)}
			// The radios and the option texts take each press and key, so the root
			// is the group of the stops (`Mark`).
			data-mark-group=""
			className={cn(k({ color }).choice.base, className)}
			onBlur={handleBlur}
		>
			{caption('start', start)}

			<span
				data-slot="switch-choice-track"
				data-position={position}
				data-static={dataAttr(!live)}
				className={k({ swipe }).choice.track}
				{...hostProps}
			>
				{zone('start', start.value)}
				{zone('center', null, offLabel ?? intl.formatMessage(messages.off))}
				{zone('end', end.value)}

				<MarkScope orientation="horizontal" animate={animate}>
					<span data-slot="switch-choice-stops" className={k().stops.base}>
						{POSITIONS.map((at) => (
							<span key={at} className={k().stops.stop}>
								{position === at && (
									<Mark
										key={markKey}
										ref={markRef}
										data-slot="switch-choice-thumb"
										aria-hidden="true"
										data-checked={dataAttr(at !== 'center')}
										className={k().thumb}
									/>
								)}
							</span>
						))}
					</span>
				</MarkScope>
			</span>

			{caption('end', end)}
		</div>
	)
}
