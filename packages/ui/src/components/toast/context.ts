'use client'

import { createContext } from '../../core/create-context'
import type { ToastData, ToastDismissReason, ToastInput } from './types'

export type ToastContextValue = {
	toast: (data: ToastInput) => string
	/**
	 * Takes no reason, deliberately. The viewport context has its own `dismiss`, which
	 * does take one. The reason vocabulary, however, belongs to the provider: an
	 * application dismissal is `'dismissed'` by definition. A caller that claims
	 * `'timeout'` or `'evicted'` would turn a closed set into an open one.
	 *
	 * The provider gives this context a separate one-parameter closure. Thus a call with
	 * extra arguments, as from `ids.forEach(dismiss)`, still reports `'dismissed'`.
	 */
	dismiss: (id: string) => void
}

export type ToastViewportContextValue = {
	toasts: ToastData[]
	dismiss: (id: string, reason?: ToastDismissReason) => void
	pause: () => void
	resume: () => void
	reset: (id: string) => void
	/**
	 * Counts the toast `id` as shown by a viewport, from the mount of its item.
	 * The returned call ends the count, at the end of the exit of the item.
	 */
	show: (id: string) => () => void
	/** Tells the provider that the item of the toast `id` committed its `dismissed` mark. */
	marked: (id: string) => void
}

const toast = createContext<ToastContextValue>('Toast')

/** The toast API of the nearest `<ToastProvider>`, which {@link useToast} reads. */
export const ToastContext = toast[0]

/**
 * Caller-facing toast API from the nearest `<ToastProvider>`: `toast(data)`
 * enqueues a toast and returns its id, `dismiss(id)` removes it.
 *
 * @remarks
 * `UIProvider` mounts a `ToastProvider` and its `Toast` viewport, so the hook
 * works anywhere under it with no setup. A `ToastProvider` in the subtree
 * gives its descendants a queue of their own. Throws outside a provider.
 */
export const useToast = toast[1]

/**
 * Viewport state the `<Toast>` viewport consumes: the live toast list plus the
 * dismiss / pause / resume / reset handlers, and the presence calls `show` and `marked`.
 *
 * @internal
 */
export const [ToastViewportContext, useToastViewport] =
	createContext<ToastViewportContextValue>('ToastViewport')
