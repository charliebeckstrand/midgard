'use client'

/**
 * A listener of the overlay signal. It can give a function that runs when no
 * surface is open any more.
 */
export type OverlaySignalListener = () => (() => void) | undefined

/** Each listener, with the surface that it belongs to, if any. */
const listeners = new Map<OverlaySignalListener, object | undefined>()

/** The number of open surfaces that sent the signal. */
let openSurfaces = 0

/**
 * The functions that the listeners gave while a surface was open. They run
 * when the last open surface closes. A set, so a listener that gives the same
 * function for two signals runs it one time.
 */
const restores = new Set<() => void>()

/**
 * Broadcasts an overlay-lifecycle signal. Each surface that a reader opens on
 * purpose fires it on open. These are an `Overlay` (dialog, sheet, drawer) and
 * each layer of the dismiss stack that a floating surface opens, such as a
 * popover, a menu, or a listbox (`useFloatingDismissal`). Non-modal floats such
 * as tooltips subscribe and close on any signal. Carries no payload.
 *
 * A surface can open in another surface, such as a Listbox in a Popover. The
 * functions that the listeners gave therefore run only when the last open
 * surface closes, so a tooltip does not open again over the outer surface.
 *
 * @param source - The surface that sends the signal. A listener that
 * subscribed with the same `source` does not get the signal, so a surface does
 * not close itself.
 * @returns A function that the surface calls when it closes. A second call
 * does nothing.
 *
 * @internal
 */
export function notifyOverlaySignal(source?: object): () => void {
	openSurfaces += 1

	// A copy of the map: a listener that subscribes or unsubscribes during the
	// call changes the next signal, not this one.
	for (const [listener, owner] of [...listeners]) {
		if (source !== undefined && owner === source) continue

		const restore = listener()

		if (restore) restores.add(restore)
	}

	let closed = false

	return () => {
		if (closed) return

		closed = true

		openSurfaces -= 1

		if (openSurfaces > 0) return

		const pending = [...restores]

		restores.clear()

		for (const restore of pending) restore()
	}
}

/**
 * Subscribes to the overlay-lifecycle signal; the listener fires whenever any
 * surface opens. Non-modal floats (tooltips) use it to close when a modal
 * surface takes over. A listener can give a function that runs when no surface
 * is open any more.
 *
 * @param owner - The surface that the listener belongs to. The signal of that
 * surface does not go to the listener.
 * @returns An unsubscribe function that removes the listener. It does not stop
 * a function that the listener gave for an earlier signal.
 * @see {@link notifyOverlaySignal}
 *
 * @internal
 */
export function subscribeOverlaySignal(
	listener: OverlaySignalListener,
	owner?: object,
): () => void {
	listeners.set(listener, owner)

	return () => {
		listeners.delete(listener)
	}
}
