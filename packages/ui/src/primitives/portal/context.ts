'use client'

import { useSyncExternalStore } from 'react'
import { createContext } from '../../core/create-context'
import { noopSubscribe } from '../../utilities/noop'

/**
 * A DOM node to teleport portaled UI into, or `null` to defer to each
 * portal's own fallback (`document.body` / floating-ui's default root).
 */
export type PortalContainer = HTMLElement | null

/**
 * A {@link PortalContainer} that a reader can follow. The store keeps one
 * identity while its container changes, so a new container renders only the
 * readers of the container, and not each consumer of the context.
 *
 * @internal
 */
export type PortalContainerStore = {
	/** The current container. */
	get: () => PortalContainer
	/** Calls `listener` when the container changes, and gives the unsubscribe. */
	subscribe: (listener: () => void) => () => void
}

/**
 * A store that always holds `container`.
 *
 * @param container - The container of the store.
 * @returns A store whose container does not change.
 *
 * @internal
 */
export function createPortalContainerStore(container: PortalContainer): PortalContainerStore {
	return { get: () => container, subscribe: noopSubscribe }
}

/**
 * Portal container context: the store of the default node that library portals
 * (overlays, floating surfaces, dropdown panels, toasts) render into. The
 * user-facing `<UIProvider>` (which registers it) lives in `providers/ui`, and
 * a `BreakpointFrame` with `viewport` gives its box. Primitives and components
 * consume `usePortalContainer` here without depending on either.
 *
 * @defaultValue A store of `null` outside any provider, leaving each portal to
 * fall back to its own default.
 *
 * @internal
 */
export const [PortalContext, usePortalContext] = createContext<PortalContainerStore>('Portal', {
	default: createPortalContainerStore(null),
})

/**
 * The id of the nearest {@link Portal}, or `null` outside each portal.
 *
 * @remarks
 * React context crosses a portal, but a surface ends at one. A dialog that a
 * button in an alert opens is not part of the alert. A context that a surface
 * keeps to itself records this id where the surface provides it. A consumer in
 * another portal reads another id, and ignores the context.
 *
 * @internal
 */
export const [PortalScopeContext, usePortalScope] = createContext<string | null>('PortalScope', {
	default: null,
})

/**
 * Resolves the effective portal container for a single call site. An explicit
 * per-call `container` wins, then the ambient `<UIProvider>` value, then
 * `null` (the caller's own fallback).
 */
export function usePortalContainer(container?: PortalContainer): PortalContainer {
	const store = usePortalContext()

	// The server render and the hydration render read the same store, so the
	// server snapshot is the current value.
	const ambient = useSyncExternalStore(store.subscribe, store.get, store.get)

	return container ?? ambient
}

/**
 * The root node of the nearest surface that a `Portal` mounts: the root of an
 * `Overlay`, or the positioned wrapper of a `FloatingSurface`. A portal that
 * opens in the content of the surface, and that has no `reference` of its own,
 * publishes the node as its reference. The value is a getter with one identity
 * for the life of the surface, so the mount of the node does not render the
 * content again.
 *
 * @remarks Each surface gives its own node, so the reference is always the
 * nearest surface of either kind. A Dialog that opens from a Popover in a Sheet
 * thus has the Popover as its reference, and the Popover keeps the Dialog.
 *
 * @internal
 */
export const [PortalSurfaceContext] = createContext<(() => HTMLElement | null) | null>(
	'PortalSurface',
	{ default: null },
)
