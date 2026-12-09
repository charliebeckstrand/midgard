'use client'

import { X } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { cn } from '../../core/cn'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import { useControllableFlag } from '../../hooks/use-controllable'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/alert'
import { IconButton } from '../icon-button'
import type { AlertProps } from './alert'
import { AlertFrame } from './alert-frame'
import { isPolite, resolveAlertColor } from './alert-severity'

/**
 * The client tier of {@link Alert}: the open state, the close button, the
 * return of the focus, and the announcer. It renders the static
 * {@link AlertFrame}, and gives it the close button.
 *
 * @internal
 */
export function AlertState({
	closable,
	defaultOpen = true,
	open: openProp,
	onOpenChange,
	announceOnMount = false,
	returnFocusTo,
	ref: consumerRef,
	...props
}: AlertProps) {
	const [open, setOpen] = useControllableFlag({
		value: openProp,
		defaultValue: defaultOpen,
		onValueChange: onOpenChange,
	})

	const intl = useIntl()

	const ref = useRef<HTMLDivElement>(null)

	// The announcer reads `ref`, so a consumer `ref` joins it.
	const setRoot = useComposedRefs(ref, consumerRef)

	// Set when the close button is pressed. The focus moves only on the commit
	// that closes the alert, because a controlled alert can stay open.
	const closePressedRef = useRef(false)

	useLayoutEffect(() => {
		if (open || !closePressedRef.current) return

		closePressedRef.current = false

		// Moves focus to the caller's element rather than <body> (WCAG 2.4.3).
		focusFromInput(returnFocusTo?.current)
	}, [open, returnFocusTo])

	// Screen readers can miss `role="status"` (info/success) when the live
	// region and its text are inserted together, so an alert that opens mirrors
	// its text through the announcer (WCAG 4.1.3). `role="alert"`
	// (warning/error) announces on insertion.
	useAnnounceOnAppear(ref, open, { onMount: announceOnMount, enabled: isPolite(props.severity) })

	if (!open) return null

	const close = closable && (
		<div className={cn(k().close)}>
			<IconButton
				// A dismissal writes no field, so a locked scope, such as a
				// submitting form, leaves it live.
				lockable={false}
				variant="plain"
				color={
					props.variant === 'solid' ? 'inherit' : resolveAlertColor(props.severity, props.color)
				}
				data-slot="alert-close"
				aria-label={intl.formatMessage(intlMessages.close)}
				icon={X}
				onClick={() => {
					closePressedRef.current = true

					setOpen(false)
				}}
			/>
		</div>
	)

	return <AlertFrame {...props} ref={setRoot} close={close} />
}
