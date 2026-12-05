'use client'

import { useComposedRefs } from 'motion/react'
import { type ChangeEvent, type ComponentProps, useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControllableFlag } from '../../hooks/use-controllable'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useFormResetSync } from '../../hooks/use-form-reset-sync'
import { useFormToggle } from '../../primitives/form/use-form-toggle'
import { Mark, MarkScope } from '../../primitives/mark'
import { TouchTarget } from '../../primitives/touch'
import { k, type SwitchVariants } from '../../recipes/kata/switch'
import { useControlProps } from '../control/use-control-props'
import { useControlScope } from '../control/use-control-scope'
import { useSwitchDrag } from './use-switch-drag'

/** Props for {@link Switch}: the recipe `color` and the `size` step, an input `ref`, and native `<input>` attributes minus `type`/`size`. */
export type SwitchProps = SwitchVariants & {
	/**
	 * Initial checked state when uncontrolled.
	 * @defaultValue false
	 */
	defaultChecked?: boolean
	/**
	 * Keeps the state of the switch. A click or a Space press does not change it,
	 * and `onChange` does not fire. The switch keeps the focus, submits its value,
	 * and sets `aria-readonly`. When omitted, it takes the value of an enclosing
	 * `<Control>` or `<Field>`.
	 * @defaultValue `false`, or the state of the enclosing Control.
	 */
	readOnly?: boolean
	/**
	 * Sets the invalid state on or off, over the bound field and the Control.
	 * When omitted, inherits from Control / Form context.
	 * @defaultValue `false`, or `true` when the bound form field has an error or the enclosing Control has the `error` severity.
	 */
	invalid?: boolean
	/**
	 * Whether the thumb moves: it travels to the other end of the track, and
	 * from the pointer to its stop after a drag. Set `false` to paint it at its
	 * stop with no motion. Under reduced motion, or with the Mark motion setting
	 * `'reduced'` of `AppearanceProvider`, it fades to its stop and does not
	 * travel. With the setting `'none'`, it never moves.
	 *
	 * @defaultValue true
	 */
	animate?: boolean
} & Omit<ComponentProps<'input'>, 'type' | 'size' | 'defaultChecked' | 'readOnly'>

/**
 * A switch that turns a setting on or off. It is a native checkbox with
 * `role="switch"`. It is controlled via `checked`, or uncontrolled. Owns its
 * checked state, keeping `aria-checked` in sync. Integrates with enclosing
 * `<Form>` and `<Control>` for binding and validation. The track takes the step
 * of the nearest density scope, and an explicit `size` opens a scope on the
 * label. An explicit `checked` prop wins over the bound field, and `onChange`
 * fires in either mode. `className`, `style`, and `hidden` go to the visible
 * track, and the other native attributes go to the input. The hit area floors
 * at the minimums of `TouchTarget`, 24 px on a fine pointer and 44 px on a
 * coarse pointer, and the track keeps its size. An `aria-labelledby` merges
 * after the label of the enclosing Field, and it wins over `aria-label`.
 *
 * The thumb is a `Mark` at the stop of the state. A press on the switch that
 * moves more across the track than along the block axis drags the thumb, and
 * the release sets the state of the end that the thumb is nearer to. The
 * change fires as a click of the input, so `onClick` and `onChange` see it as
 * they see a click. A press that moves less is a click, and a swipe along the
 * block axis scrolls the page. In a box that scrolls sideways, a finger drags
 * only from the thumb, so a sideways swipe off the thumb scrolls the box.
 */
export function Switch({
	className,
	style,
	hidden,
	color,
	size,
	id,
	disabled,
	readOnly,
	required,
	invalid,
	name,
	checked,
	defaultChecked,
	onChange,
	animate = true,
	ref,
	'aria-labelledby': ariaLabelledBy,
	'aria-describedby': ariaDescribedBy,
	...props
}: SwitchProps) {
	const {
		checked: resolvedChecked,
		onChange: resolvedOnChange,
		invalid: boundInvalid,
	} = useFormToggle({ name, checked, onChange })

	// `role="switch"` requires `aria-checked` to track the live value. Owning
	// the state here keeps it in sync for controlled and uncontrolled usage.
	const [on, setOn] = useControllableFlag({
		value: resolvedChecked,
		defaultValue: defaultChecked,
	})

	// React-control the input only when a `checked` prop or form binding drives it.
	// Without one, rendering `checked={on}` makes the input perpetually
	// controlled and a native `<button type="reset">` cannot revert it. The latch
	// is the latch of `useControllableFlag`, so the input stays controlled with
	// the hook after a later `undefined` (§7.3).
	const controlled = useControlledLatch(resolvedChecked)

	// A native form reset reverts the uncontrolled input without firing onChange;
	// mirror the reverted value into the owned aria state.
	const resetRef = useFormResetSync(!controlled, (input) => setOn(input.checked))

	const inputRef = useRef<HTMLInputElement>(null)

	const setRef = useComposedRefs(resetRef, inputRef, ref)

	const {
		id: resolvedId,
		disabled: resolvedDisabled,
		required: resolvedRequired,
		readOnly: resolvedReadOnly,
		validation,
		'aria-labelledby': labelledBy,
		'aria-describedby': describedBy,
	} = useControlProps({
		id,
		disabled,
		required,
		readOnly,
		'aria-labelledby': ariaLabelledBy,
		'aria-describedby': ariaDescribedBy,
		invalid: boundInvalid,
		explicitInvalid: invalid,
	})

	const scope = useControlScope(name, resolvedId)

	// A drag sets its end through a click of the input, so the change is the
	// change of a click: the read-only undo, a canceled click, and the bound
	// field each apply.
	const live = !resolvedDisabled && !resolvedReadOnly

	const { markRef, markKey, swipe, hostProps } = useSwitchDrag({
		stop: on ? 1 : 0,
		stops: 2,
		live,
		onDrop: (stop) => {
			if (stop !== (on ? 1 : 0)) inputRef.current?.click()
		},
	})

	// A read-only switch undoes the toggle and does not call the resolved handler.
	// The write goes through the setter, so the change tracker of React keeps the
	// correct value, as on Checkbox.
	//
	// A canceled click gets the same undo. React reads the toggle before the
	// browser restores the value, so it sends a change that does not occur. The
	// `onClick` handlers run before this handler, so the click event shows the
	// cancel. Without the undo, the tracker keeps the toggled value and React
	// then misses the next change.
	const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
		if (resolvedReadOnly || event.nativeEvent.defaultPrevented) {
			event.currentTarget.checked = !event.currentTarget.checked

			return
		}

		setOn(event.target.checked)

		resolvedOnChange?.(event)
	}

	return (
		<label
			data-slot="control"
			data-density={size}
			data-disabled={dataAttr(resolvedDisabled)}
			// The input takes each press and key, so the label is the group of the
			// two stops (`Mark`).
			data-mark-group=""
			hidden={hidden}
			style={style}
			className={cn(k({ color, swipe }).base, className)}
			{...hostProps}
		>
			<TouchTarget>
				<input
					// Consumer props spread first; the switch role, the synced
					// aria-checked, the read-only state, the controlled wiring, and
					// data-slot below take precedence.
					{...props}
					type="checkbox"
					role="switch"
					data-slot="switch"
					ref={setRef}
					id={scope.id}
					name={name}
					disabled={resolvedDisabled}
					required={resolvedRequired}
					{...(controlled ? { checked: on } : { defaultChecked: defaultChecked ?? false })}
					aria-checked={on}
					aria-readonly={ariaAttr(resolvedReadOnly)}
					onChange={handleChange}
					aria-labelledby={labelledBy}
					aria-describedby={describedBy}
					{...validation}
					className={k().input}
				/>
				<MarkScope orientation="horizontal" animate={animate}>
					<span data-slot="switch-stops" className={k().stops.base}>
						{[false, true].map((at) => (
							<span
								key={String(at)}
								data-grip={dataAttr(on === at)}
								className={k({ grip: live && on === at }).stops.stop}
							>
								{on === at && (
									<Mark
										key={markKey}
										ref={markRef}
										data-slot="switch-thumb"
										aria-hidden="true"
										data-checked={dataAttr(at)}
										className={k().thumb}
									/>
								)}
							</span>
						))}
					</span>
				</MarkScope>
			</TouchTarget>
		</label>
	)
}
