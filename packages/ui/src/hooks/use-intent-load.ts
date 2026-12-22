'use client'

import { useCallback } from 'react'
import { noop } from '../utilities/noop'
import { getLazyModule, useIdleLoad } from './use-idle-load'

/** The result of {@link useIntentLoad}. */
export type IntentLoad<T> = {
	/** The resolved value, or `undefined` before the idle load or a request resolves. */
	module: T | undefined
	/**
	 * Gives the value to `then`. When the value is there, `then` runs in the
	 * same call, so a state change in it goes into the render of the press.
	 * Before that, the call starts the load, and runs `then` when the value
	 * arrives, in the render that gets the value. A failed load does not call
	 * `then`. It gives the error to `onError`. With no `onError`, the rejection
	 * is not caught.
	 */
	request: (then: (module: T) => void, onError?: (error: unknown) => void) => void
	/**
	 * Starts the load and ignores the result, a failure too. The next `request`
	 * loads again and reports its own. Give it to the pointer enter, the
	 * pointer down, and the focus of the trigger. It has a stable identity.
	 */
	preload: () => void
}

/**
 * Loads a value in idle time after the mount, as {@link useIdleLoad} does, and
 * also loads it on the intent of the reader. Use it for the trigger of a surface
 * that loads its code before it opens. A menu and a dialog are examples.
 *
 * @remarks
 * `preload` starts the load on a pointer or a focus, before the idle callback.
 * `request` loads on a press. It keeps one order: the value arrives, and
 * then `then` runs, so the surface renders before it opens. The idle load, the
 * preload, and the request share one load of the loader, and each mount of the
 * loader gets the value. To show a failed load, give `onError` to `request`.
 * @param load - The load, such as `() => import('./panel')`. It must keep its
 *   identity: declare it at module scope.
 * @returns The value, `request`, and `preload`.
 * @example
 * ```tsx
 * const loadPanel = () => import('./panel')
 *
 * function Trigger() {
 *   const [open, setOpen] = useState(false)
 *
 *   const { module, request, preload } = useIntentLoad(loadPanel)
 *
 *   return (
 *     <>
 *       <Button onPointerEnter={preload} onFocus={preload} onClick={() => request(() => setOpen(true))}>
 *         Open
 *       </Button>
 *       {module && <module.Panel open={open} onOpenChange={setOpen} />}
 *     </>
 *   )
 * }
 * ```
 */
export function useIntentLoad<T>(load: () => Promise<T>): IntentLoad<T> {
	const lazy = getLazyModule(load)

	const module = useIdleLoad(load)

	const request = (then: (module: T) => void, onError?: (error: unknown) => void) => {
		if (module !== undefined) {
			then(module)

			return
		}

		void lazy.load().then(then, onError)
	}

	const preload = useCallback(() => void lazy.load().catch(noop), [lazy])

	return { module, request, preload }
}
