'use client'

import { useInteractions } from '@floating-ui/react'
import type { FocusEvent, KeyboardEvent, RefObject } from 'react'
import { useCallback, useId, useRef } from 'react'
import { useControllableFlag } from '../../hooks/use-controllable'
import type { FloatingPlacement } from '../../primitives/floating/floating-middleware'
import { useFloatingDisclosure } from '../../primitives/floating/use-floating-disclosure'
import { useFloatingReference } from '../../primitives/floating/use-floating-reference'

type PickerPopoverOptions = {
	placement: FloatingPlacement
	open?: boolean
	defaultOpen?: boolean
	/** The public callback of the picker. It fires on each open and each close. */
	onOpenChange: ((open: boolean) => void) | undefined
	readOnly: boolean
	/** Marks the bound field touched. Each close and each blur of the closed picker calls it. */
	setTouched: () => void
	/** The side effect of the variant on an open. */
	onOpen?: () => void
	/** The side effect of the variant on a close. */
	onClose?: () => void
	/**
	 * The element that gets focus when the dialog closes. Default: `triggerRef`.
	 * The DatePicker `input` mode sets the input, because the first button in the
	 * wrapper is not the field.
	 */
	returnFocusTo?: RefObject<HTMLElement | null>
}

/**
 * The dialog popover that the DatePicker variants and ColorPicker share: the
 * open state, the floating panel, and the dialog id.
 *
 * `readOnly` keeps the trigger focusable and the value submitted, but blocks
 * each open path. A close stays allowed, so that a panel that a caller opened
 * can still dismiss, as in Listbox. A close is the blur of the field, so it
 * marks the field touched, and the rules of `validateOn="touched"` run. A blur
 * that leaves the closed picker does the same through `onReferenceBlur`.
 *
 * The trigger and the panel set their own roles, so floating-ui's `useRole` is
 * off. When it is on, it puts the popup ARIA on the positioning wrapper as well
 * as on the trigger. Then a screen reader finds two controls for one dialog.
 *
 * The trigger is a select-only combobox, so ArrowDown and ArrowUp open a
 * closed panel, as on Listbox. `onTriggerKeyDown` holds this rule. A disabled
 * trigger is natively disabled and gets no key event.
 *
 * @returns The `refs`, `floatingStyles`, `context`, and `getReference` of
 * {@link useFloatingDisclosure}, the prop getters of its dismiss interaction,
 * and `open`, `openPicker`,
 * `closePicker`, `onOpenChange`, `onTriggerKeyDown`,
 * `onReferenceBlur`, `triggerRef`,
 * `returnFocusRef` (the element that gets focus when the dialog closes),
 * `setReference`, and `dialogId`.
 * @internal
 */
export function useControlPickerPopover({
	placement,
	open: openProp,
	defaultOpen,
	onOpenChange: onOpenChangeProp,
	readOnly,
	setTouched,
	onOpen,
	onClose,
	returnFocusTo,
}: PickerPopoverOptions) {
	const [open, setOpen] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChangeProp,
	})

	const openPicker = useCallback(() => {
		if (readOnly) return

		setOpen(true)

		onOpen?.()
	}, [onOpen, readOnly, setOpen])

	const closePicker = useCallback(() => {
		setOpen(false)

		onClose?.()

		setTouched()
	}, [onClose, setOpen, setTouched])

	const handleOpenChange = useCallback(
		(nextOpen: boolean) => {
			if (nextOpen) openPicker()
			else closePicker()
		},
		[closePicker, openPicker],
	)

	// While open, the modal dialog holds the focus, so the trigger takes keys
	// only while closed.
	const onTriggerKeyDown = useCallback(
		(event: KeyboardEvent<HTMLElement>) => {
			if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return

			event.preventDefault()

			openPicker()
		},
		[open, openPicker],
	)

	// The reference holds the trigger and its affixes, such as a clear button, so
	// a move between them is no blur of the field. While the panel is open, the
	// focus can go into it, and the close then marks the field touched.
	const onReferenceBlur = useCallback(
		(event: FocusEvent<HTMLElement>) => {
			if (open || event.currentTarget.contains(event.relatedTarget)) return

			setTouched()
		},
		[open, setTouched],
	)

	const triggerRef = useRef<HTMLElement | null>(null)

	const returnFocusRef = returnFocusTo ?? triggerRef

	const { refs, floatingStyles, context, getReference, dismiss } = useFloatingDisclosure({
		placement,
		open,
		onOpenChange: handleOpenChange,
		offset: 8,
		// A panel taller than the space on its side of the trigger shrinks into that
		// space and scrolls, as a menu does.
		fitHeight: true,
		returnFocusTo: returnFocusRef,
	})

	const { getReferenceProps, getFloatingProps } = useInteractions([dismiss])

	// The panel takes this id, and the trigger names it in `aria-controls`.
	const dialogId = useId()

	// The public open-change entry is the handler of the floating-ui context, so
	// a close reason from the caller gets to the focus return in
	// `useFloatingFocusReturn`. The engine makes a new `context` at each reposition,
	// but `onOpenChange` keeps one identity for the mount.
	const { onOpenChange } = context

	// Captures the trigger in `triggerRef`. The trigger is the default
	// `returnFocusTo`, because `FloatingFocusManager` runs with
	// `returnFocus={false}`. The shared hook never gives `setReference` a `null`
	// during deletion effects (see {@link useFloatingReference}).
	const setReference = useFloatingReference<HTMLElement>(refs.setReference, triggerRef, undefined)

	return {
		refs,
		floatingStyles,
		context,
		getReference,
		getReferenceProps,
		getFloatingProps,
		open,
		openPicker,
		closePicker,
		onOpenChange,
		onTriggerKeyDown,
		onReferenceBlur,
		triggerRef,
		returnFocusRef,
		setReference,
		dialogId,
	}
}
