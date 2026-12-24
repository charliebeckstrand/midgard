'use client'

import { useComposedRefs } from 'motion/react'
import type { FocusEvent, KeyboardEvent, ReactNode, Ref, RefObject } from 'react'
import { useRef } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { SelectTriggerProps } from '../../primitives/select/select-trigger'
import { SelectTrigger } from '../../primitives/select/select-trigger'
import { HeadlessProvider } from '../../providers/headless'
import type { ValidationAttrs } from '../../utilities/validation-attrs'
import { Button } from '../button'
import { useControlAffixText } from './use-control-affix-text'
import { useControlFallbackLabel } from './use-control-fallback-label'

/**
 * The part of the state of a popover picker that {@link ControlPickerTrigger}
 * reads. The state hook of each picker returns it, so a picker passes its state
 * whole.
 *
 * @internal
 */
export type ControlPickerTriggerState = {
	open: boolean
	onOpenChange: (open: boolean) => void
	triggerId?: string
	/** The id of the dialog panel. The trigger names it in `aria-controls` while open. */
	dialogId?: string
	describedBy?: string
	/**
	 * The ids that name the trigger. When it is set, the trigger takes no
	 * fallback name.
	 */
	labelledBy?: string
	setReference: (node: HTMLElement | null) => void
	getReferenceProps: () => Record<string, unknown>
	/** Sets the native `disabled` attribute. */
	disabled?: boolean
	/**
	 * Sets `aria-readonly` and `data-readonly`. The trigger stays focusable, and
	 * the open setter of the picker refuses the open.
	 */
	readOnly?: boolean
	/** Sets `aria-required`. */
	required?: boolean
	/** The resolved validation attributes. The frame paints its ring from them. */
	validation?: ValidationAttrs
	/** The keys of the closed trigger. */
	onTriggerKeyDown: (event: KeyboardEvent<HTMLElement>) => void
	/** The blur of the frame, which marks the bound field touched. */
	onReferenceBlur: (event: FocusEvent<HTMLElement>) => void
}

type ControlPickerTriggerProps = {
	/** The state of the picker. */
	state: ControlPickerTriggerState
	/** The slots of the kata of the picker. `field` is the class of the button. */
	slots: SelectTriggerProps['slots'] & { readonly field: string }
	/**
	 * The density step of the picker. Omit it to take the step of the nearest
	 * density scope. A step makes the trigger a density scope.
	 */
	size?: SelectTriggerProps['size']
	/** The name of the trigger when no Field label or native label names it. */
	label: string
	/** The `data-slot` of the button. */
	'data-slot': string
	/** The content of the prefix slot, outside the button. Plain text also describes the button. */
	prefix?: ReactNode
	/** The content of the suffix slot, outside the button. Plain text also describes the button. */
	suffix?: ReactNode
	/** The button node. The trigger uses its own ref when this is omitted. */
	buttonRef?: RefObject<HTMLButtonElement | null>
	/** The ref of the consumer of the picker. The button node joins it with `buttonRef`. */
	ref?: Ref<HTMLButtonElement>
	className?: string
	/** The content of the button: the value and the icon of the picker. */
	children: ReactNode
}

/**
 * The trigger of a popover picker, which DatePicker and ColorPicker share: a
 * Control-framed button that opens the dialog of the picker.
 *
 * @remarks The button has `role="combobox"`, as on Listbox. A select-only
 * combobox takes its value from its content, so a screen reader announces the
 * value after the name. The role also makes `aria-readonly` and
 * `aria-required` valid. A Label of the enclosing Field names the trigger
 * through its `for`. An `aria-labelledby` from the state names the trigger
 * in place of that native label. Only where no label names it does the
 * trigger take the name `label` (WCAG 4.1.2). A read-only trigger keeps its
 * tab stop, so a keyboard or a screen reader can reach it and read the value.
 * Only `disabled` sets the native `disabled` attribute. Plain text in an affix
 * describes the button, as it describes the field of an `Input`.
 * @internal
 */
export function ControlPickerTrigger({
	state,
	slots,
	size,
	label,
	'data-slot': slot,
	prefix,
	suffix,
	buttonRef,
	ref: consumerRef,
	className,
	children,
}: ControlPickerTriggerProps) {
	const {
		open,
		onOpenChange,
		triggerId,
		dialogId,
		describedBy,
		labelledBy,
		setReference,
		getReferenceProps,
		disabled = false,
		readOnly = false,
		required = false,
		validation,
		onTriggerKeyDown,
		onReferenceBlur,
	} = state

	const ownRef = useRef<HTMLButtonElement>(null)

	const ref = buttonRef ?? ownRef

	const setRefs = useComposedRefs(ref, consumerRef)

	const fallbackLabel = useControlFallbackLabel(label, ref)

	// The suffix id comes after the prefix id, so AT reads the affixes in the
	// order that they show.
	const suffixText = useControlAffixText(suffix, describedBy, disabled)

	const prefixText = useControlAffixText(prefix, suffixText.describedBy, disabled)

	return (
		// An explicit `size` makes the trigger a density scope. Without it, the
		// stepped classes of the control bridge take the step of the nearest scope.
		<SelectTrigger
			open={open}
			setReference={setReference}
			getReferenceProps={getReferenceProps}
			slots={slots}
			size={size}
			className={className}
			prefix={prefixText.node}
			suffix={suffixText.node}
			// The frame takes the press, as on Listbox, so a press on an affix also
			// opens the picker. A press on the button bubbles here. The clear button
			// stops its press. A disabled button gets no click, so the frame checks
			// `disabled` for a press on an affix.
			frameProps={{
				onClick: () => {
					if (!disabled) onOpenChange(!open)
				},
				// A press on an affix takes the focus from the button before the click
				// opens the panel, and so does a press on the button in Safari. That is
				// no blur of the field, so a button with the focus keeps it.
				onMouseDown: (event) => {
					if (ref.current === document.activeElement) event.preventDefault()
				},
				onBlur: onReferenceBlur,
			}}
		>
			<HeadlessProvider>
				<Button
					ref={setRefs}
					type="button"
					id={triggerId}
					role="combobox"
					// An `aria-labelledby` wins over an `aria-label` in the name, so the
					// fallback name stays off.
					aria-label={labelledBy ? undefined : fallbackLabel}
					aria-labelledby={labelledBy}
					aria-haspopup="dialog"
					aria-expanded={open}
					aria-controls={open ? dialogId : undefined}
					aria-describedby={prefixText.describedBy}
					aria-readonly={ariaAttr(readOnly)}
					aria-required={ariaAttr(required)}
					data-slot={slot}
					disabled={disabled}
					data-readonly={dataAttr(readOnly)}
					data-open={dataAttr(open)}
					data-disabled={dataAttr(disabled)}
					{...validation}
					onKeyDown={onTriggerKeyDown}
					className={cn(slots.field)}
				>
					{children}
				</Button>
			</HeadlessProvider>
		</SelectTrigger>
	)
}
