'use client'

import type { ReactNode, RefObject } from 'react'
import { createContext } from '../../core/create-context'
import { useControlNativeLock } from './use-control-native-lock'

// Only ControlScope writes these two flags, so each scope ORs with its
// ancestor by one rule.
const [ControlScopeLockContext, useControlScopeLock] = createContext<boolean>('ControlScopeLock', {
	default: false,
})

const [ControlDisabledContext, useControlDisabledContext] = createContext<boolean>(
	'ControlDisabled',
	{ default: false },
)

// Only FormProvider writes this flag, for its own form.
const [ControlSubmitLockContext, useControlSubmitLock] = createContext<boolean>(
	'ControlSubmitLock',
	{ default: false },
)

/** Props for {@link ControlScope}. */
export type ControlScopeProps = {
	/**
	 * Locks the scope: each field in it is read-only and refuses a write, and
	 * each `Button` in it is inert. Each part keeps the focus.
	 * @defaultValue false
	 */
	locked?: boolean
	/**
	 * Disables the Control cascade of the scope, as a native
	 * `<fieldset disabled>` disables its form-associated elements.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * The element of the scope. When it is set, the scope also locks each bare
	 * native field that the element holds, because a native field reads no
	 * context. A field in a nested scope with its own element follows that scope.
	 * Render the element inside the scope, so it mounts before the scope reads it.
	 */
	root?: RefObject<HTMLElement | null>
	children: ReactNode
}

/**
 * A lock scope and a disabled scope for the Control cascade. Each flag is ORed
 * with the flag of the enclosing scope. Thus a scope inside a locked or a
 * disabled scope stays locked or disabled, and `false` cannot unlock it.
 *
 * @remarks The scope reads no form, so any region can lock, such as a
 * read-only `Fieldset` or a chat block that takes no answer. The submit lock
 * of a form is separate: see {@link useControlLock}.
 * @internal
 */
export function ControlScope({
	locked = false,
	disabled = false,
	root,
	children,
}: ControlScopeProps) {
	const scopeLocked = useControlScopeLock() || locked

	const disabledByAncestor = useControlDisabledContext()

	const submitting = useControlSubmitLock()

	// The native fields take the lock that `useControlLock` gives to the
	// children: the lock of the scope, or the submit of the nearest form.
	useControlNativeLock(root, scopeLocked || submitting)

	return (
		<ControlScopeLockContext value={scopeLocked}>
			<ControlDisabledContext value={disabledByAncestor || disabled}>
				{children}
			</ControlDisabledContext>
		</ControlScopeLockContext>
	)
}

/**
 * Sets the submit lock of one form. Each form provider renders it for its own
 * store, so the lock of a form never reaches the fields of another form, such
 * as a filter bar inside the form.
 *
 * @param props.submitting - Whether a submit of this form runs.
 * @internal
 */
export function ControlSubmitLock({
	submitting,
	children,
}: {
	submitting: boolean
	children: ReactNode
}) {
	return <ControlSubmitLockContext value={submitting}>{children}</ControlSubmitLockContext>
}

/**
 * Whether the enclosing scope is locked. A locked scope shows its fields as
 * read-only, refuses each write of a bound field, and makes its buttons inert,
 * while each part keeps the focus.
 *
 * @returns `true` in a locked {@link ControlScope}, or while a submit of the
 * nearest form runs. Else `false`.
 * @internal
 */
export function useControlLock(): boolean {
	const scope = useControlScopeLock()

	const submit = useControlSubmitLock()

	return scope || submit
}

/**
 * Whether an enclosing scope is disabled. A native `<fieldset disabled>`
 * disables only the form-associated elements in it. This flag carries the state
 * to each control of the Control cascade, such as a canvas or a slider track.
 *
 * @returns `true` in a disabled {@link ControlScope}, or `false` outside one.
 * @internal
 */
export function useControlDisabled(): boolean {
	return useControlDisabledContext()
}
