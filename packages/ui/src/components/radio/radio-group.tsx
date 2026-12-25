'use client'

import type { ComponentProps } from 'react'
import { useCallback, useMemo } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useFormValue } from '../../primitives/form/use-form-value'
import { MarkScope } from '../../primitives/mark'
import { ToggleGroup } from '../../primitives/toggle/toggle-group'
import { k as grid } from '../../recipes/kata/columns'
import type { RadioCardVariant } from '../../recipes/kata/radio-card'
import { k as card } from '../../recipes/kata/radio-card'
import type { ResponsiveColumnCount } from '../../structure/columns/variants'
import { useControl } from '../control/context'
import { useControlName } from '../control/use-control-name'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { RadioGroupContext } from './context'

/**
 * Props for {@link RadioGroup}. Give the group a name: the Label of an
 * enclosing `<Field>`, an `aria-label`, or an `aria-labelledby`.
 *
 * @remarks
 * The group holds the value of its radios when it sets `value`,
 * `defaultValue`, `onValueChange`, or `name`, or takes the `name` of the
 * enclosing Field. The group binds the Form field of that name
 * (CONVENTIONS §7.2), and not each {@link Radio}, because a radio group is one
 * value across its inputs.
 */
// An enclosing `<fieldset>`'s `<legend>` does not name a `radiogroup` div.
export type RadioGroupProps<T extends string | number = string> = {
	/**
	 * The value of the checked radio. `undefined` leaves the group uncontrolled,
	 * and `null` keeps it controlled with no radio checked (CONVENTIONS §7.3).
	 */
	value?: T | null
	/** The value of the radio that is checked first, when the group is uncontrolled and not bound to a Form field. */
	defaultValue?: T
	/** Fires with the `value` of the radio that the user checks. */
	onValueChange?: (value: T | null) => void
	/**
	 * Binds the value to the enclosing Form field of this name (CONVENTIONS
	 * §7.2). It is not the native grouping name. The radios group under the id
	 * of the group, so two groups bound to different fields never merge.
	 */
	name?: string
	/**
	 * Keeps the selection of the group. A click, a Space press, or an arrow key
	 * does not check a radio, and `onChange` does not fire. The arrow keys still
	 * move the focus, and the checked radio submits its value. The group sets
	 * `aria-readonly`. When omitted, it takes the value of an enclosing
	 * `<Control>` or `<Field>`. An explicit value reaches each radio in the
	 * group, over a Control. `readOnly={false}` thus makes the radios of the
	 * group editable under a read-only Control. A locked scope, such as a
	 * read-only `<Fieldset>`, still wins.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state of the group and of each radio in it on or off,
	 * over the Control. The group sets `aria-invalid`. A radio that sets its own
	 * `invalid` keeps it. When omitted, it inherits from the enclosing Control.
	 * @defaultValue `false`, or `true` when the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * The look of the {@link RadioCard} children of the group. `outline` joins
	 * the cards into one stack: two cards share a border, and only the outer
	 * corners are round. `separated` puts a gap between the cards, and each card
	 * has round corners. A {@link Radio} does not change. The variant applies
	 * only to a stack: a group with more than one column (`columns`) shows
	 * separated cards.
	 * @defaultValue 'outline'
	 */
	variant?: RadioCardVariant
	/**
	 * The count of columns of the children, {@link RadioCard} or
	 * {@link RadioField}, as `columns` of `<Columns>`. Supports responsive
	 * breakpoints, such as `{ initial: 1, md: 2 }`. Only a bare `1` is a stack
	 * with the look of `variant`. Each other value, a responsive value included,
	 * makes the group a grid with one gap in both axes. The exception is the row
	 * gap of fields on a coarse pointer, which is wider, as in a stack of fields.
	 * Each card has round corners, whatever the `variant`, because a joined
	 * stack has one column. Thus `{ initial: 1, md: 2 }` shows separated cards
	 * at each width. The group sets `data-columns`. Use this prop, not a `grid` class, so the
	 * children of a row align.
	 * @defaultValue 1
	 */
	columns?: ResponsiveColumnCount
	/**
	 * Whether the disc of the checked radio moves: a press or a key that checks
	 * a different radio travels the disc to it. Set `false` to paint the disc at
	 * its radio with no motion. Under reduced motion, or with the Mark motion
	 * setting `'reduced'` of `AppearanceProvider`, it fades to its radio and
	 * does not travel. With the setting `'none'`, it never moves.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
} & Omit<ComponentProps<'div'>, 'defaultValue'>

/**
 * Group layout container for a set of {@link Radio} controls, rendered as a
 * `role="radiogroup"`. Give it a name: the Label of an enclosing `<Field>`, an
 * `aria-label`, or an `aria-labelledby`. An enclosing `<fieldset>` legend does
 * not name the group.
 *
 * The group is the `MarkScope` of its radios: the disc of the checked radio
 * is a `Mark`, so a press or a key that checks a different radio travels the
 * disc to it, as the mark of a Segment travels (`animate`).
 *
 * The group holds the value of its radios when it sets `value`,
 * `defaultValue`, `onValueChange`, or `name`, or takes the `name` of the
 * enclosing Field. Then each radio with a `value`
 * and no `checked` follows the group. It is checked when its `value` is the
 * value of the group. Such a radio with no `name` takes the native grouping
 * name of the group. A check of a radio calls its `onChange` and then sets the value
 * of the group. The group binds the Form field of `name`. It marks the field
 * touched on a check and on a blur. An error of that field makes each radio
 * invalid. An uncontrolled group goes back to `defaultValue` on a native form
 * reset, and `onValueChange` reports it. A group with none of these holds
 * no value, and each radio keeps its own native state.
 *
 * @remarks It adds no roving-focus or arrow-key handling: the radios of one
 * native grouping name give single selection and arrow-key navigation. A
 * read-only group sets `aria-readonly`, and each radio in it blocks the check.
 * A radio does not set `aria-readonly`, because ARIA defines it on the group.
 *
 * In a `<Field>` or `<Control>`, the group takes the id of that wrapper. A
 * `<label for>` does not name a group, so the Label of the wrapper names it
 * through `aria-labelledby`, ahead of the consumer ids. The description of the
 * wrapper joins its own `aria-describedby`. Thus a refused submit of a form moves
 * the focus into the group. The checked radio takes it, as for Tab, or the first
 * radio when none is checked. A bare {@link Radio} of the group does
 * not adopt the id, the label, or the description of the wrapper, because the wrapper is
 * for the group. The radio still takes `disabled`, `required`, `readOnly`, and
 * the validation state of the wrapper. A {@link RadioField} in the group gives
 * its radio its own id.
 * @see {@link Radio}
 */
export function RadioGroup<T extends string | number = string>({
	value,
	defaultValue,
	onValueChange,
	name: nameProp,
	id,
	readOnly,
	invalid,
	variant = 'outline',
	columns,
	animate = true,
	className,
	onBlur,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: RadioGroupProps<T>) {
	const name = useControlName(nameProp)

	const fieldId = useControl()?.id

	const valued =
		value !== undefined ||
		defaultValue !== undefined ||
		onValueChange !== undefined ||
		name !== undefined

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
		invalid: resolvedInvalid,
		'aria-labelledby': resolvedLabelledBy,
		'aria-describedby': resolvedDescribedBy,
	} = useControlProps({
		id,
		readOnly,
		invalid: boundInvalid,
		explicitInvalid: invalid,
		labelable: false,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
	})

	// A read-only group gives `true`. An explicit `readOnly={false}` gives
	// `false`, so it wins over a Control for each radio. A group with no
	// `readOnly` gives `undefined`, and each radio resolves from its own Control.
	const groupReadOnly = resolvedReadOnly || (readOnly === false ? false : undefined)

	// The id of the group, and the native grouping name of its radios. It is
	// the group's own, and never the bound field's, as on SwitchChoice.
	const scope = useControlScope(name, resolvedId, {
		required: resolvedRequired,
		disabled: resolvedDisabled,
	})

	const select = useCallback(
		(next: unknown) => {
			setValue(next as T)

			setTouched()
		},
		[setValue, setTouched],
	)

	const selection = useMemo(
		() => (valued ? { value: current, name: scope.id, select, resetRef } : undefined),
		[valued, current, scope.id, select, resetRef],
	)

	// An error of the bound field makes each radio invalid, as an explicit
	// `invalid` does.
	const groupInvalid = invalid ?? (boundInvalid ? true : undefined)

	const group = useMemo(
		() => ({ readOnly: groupReadOnly, invalid: groupInvalid, fieldId, scoped: true, selection }),
		[groupReadOnly, groupInvalid, fieldId, selection],
	)

	// The touched mark keeps the state of the field true, so a consumer `onBlur`
	// does not switch it off (CONVENTIONS §3.9).
	const handleBlur = composeEventHandlers(onBlur, () => setTouched(), {
		checkForDefaultPrevented: false,
	})

	// A bare 1 is a stack, so it keeps the look of the variant. More columns
	// are the grid of `<Columns>`, with the gap of a separated stack in both
	// axes. On a coarse pointer, the toggle kata widens the row gap of fields.
	const inColumns = columns !== undefined && columns !== 1

	// Consumer props spread first; the id, the radiogroup role, the name, the
	// description, the read-only state, and the validation state after them take
	// precedence.
	return (
		<RadioGroupContext value={group}>
			<MarkScope animate={animate}>
				<ToggleGroup
					{...props}
					className={cn(card.group, inColumns && grid({ columns, gap: 'sm' }).base, className)}
					data-variant={inColumns ? 'separated' : variant}
					data-columns={dataAttr(inColumns)}
					id={valued ? scope.id : resolvedId}
					role="radiogroup"
					aria-labelledby={resolvedLabelledBy}
					aria-describedby={resolvedDescribedBy}
					aria-readonly={ariaAttr(resolvedReadOnly)}
					aria-invalid={ariaAttr(resolvedInvalid)}
					onBlur={handleBlur}
				/>
			</MarkScope>
		</RadioGroupContext>
	)
}
