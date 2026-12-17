'use client'

import { X } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import { useLayoutEffect, useRef } from 'react'
import { cn } from '../../core/cn'
import { useAnnounceOnAppear } from '../../hooks/a11y/use-announce-on-appear'
import { useControllableFlag } from '../../hooks/use-controllable'
import { focusDropped } from '../../primitives/focus/focus-dropped'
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

	// The press of the close button, with the target that it names. It lives to
	// the end of its task, as a refused set does in `useControllable`: a close
	// that the owner accepts commits in that task, and a close that it refuses
	// commits nothing, so a later close by the owner moves no focus.
	const pressRef = useRef<{ returnFocusTo: AlertProps['returnFocusTo'] } | null>(null)

	useLayoutEffect(() => {
		const press = pressRef.current

		if (open || !press) return

		pressRef.current = null

		// Moves focus to the caller's element rather than <body> (WCAG 2.4.3).
		focusFromInput(press.returnFocusTo?.current)
	}, [open])

	// An owner can unmount the alert when the press closes it, so the close above
	// never runs. The browser then drops the focus to the body. The focus goes
	// back in a microtask, after the commit removes the alert, and only from the
	// body, as the floating focus return does.
	useLayoutEffect(
		() => () => {
			const press = pressRef.current

			if (!press) return

			queueMicrotask(() => {
				if (focusDropped()) focusFromInput(press.returnFocusTo?.current)
			})
		},
		[],
	)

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
					const press = { returnFocusTo }

					pressRef.current = press

					setOpen(false)

					// Queued after the owner sets state, so the commit of an accepted
					// close runs first.
					queueMicrotask(() => {
						if (pressRef.current === press) pressRef.current = null
					})
				}}
			/>
		</div>
	)

	return <AlertFrame {...props} ref={setRoot} close={close} />
}
