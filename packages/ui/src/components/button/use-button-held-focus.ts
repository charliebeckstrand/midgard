import type { FocusEvent, FocusEventHandler } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

/**
 * Keeps the focus of a button that disables while it holds the focus. A press
 * can disable its own button, such as Next on the last page, and the native
 * `disabled` then drops the focus to the page (WCAG 2.4.3).
 *
 * The commit that disables the button keeps it enabled and `held`. A layout
 * effect of the same commit releases a button that does not hold the focus, so
 * it takes the native `disabled` before the paint. A held button stays enabled
 * until it loses the focus. A button that mounts disabled is natively disabled
 * at once. Only a change of `disabled` and the blur of a held button render
 * again: a focus of an enabled button does not.
 *
 * @param disabled - Whether the button is disabled.
 * @param onFocus - The `onFocus` of the caller, which runs first.
 * @param onBlur - The `onBlur` of the caller, which runs first.
 * @returns `held`, which is true while a disabled button keeps the focus, and
 * the props for the button: the native `disabled`, and the focus handlers.
 * @internal
 */
export function useButtonHeldFocus(
	disabled: boolean,
	onFocus: FocusEventHandler<HTMLElement> | undefined,
	onBlur: FocusEventHandler<HTMLElement> | undefined,
) {
	// Whether the button holds the focus. A ref, so a focus does not render.
	const focusedRef = useRef(false)

	const [hold, setHold] = useState(false)

	// The `disabled` of the last render. A change holds the button for one
	// commit, and the layout effect below decides it.
	const [previous, setPrevious] = useState(disabled)

	if (previous !== disabled) {
		setPrevious(disabled)

		setHold(disabled)
	}

	useLayoutEffect(() => {
		if (hold && !focusedRef.current) setHold(false)
	}, [hold])

	const held = disabled && hold

	return {
		held,
		focusProps: {
			disabled: disabled && !held,
			// The handler of the caller runs first, and cannot cancel the tracking.
			onFocus: (event: FocusEvent<HTMLElement>) => {
				onFocus?.(event)

				focusedRef.current = true
			},
			onBlur: (event: FocusEvent<HTMLElement>) => {
				onBlur?.(event)

				focusedRef.current = false

				if (hold) setHold(false)
			},
		},
	}
}
