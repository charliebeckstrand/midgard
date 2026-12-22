'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { isComposing } from '../../utilities/is-composing'
import { lastInput } from '../../utilities/last-input'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { tooltipBody } from './tooltip-body-loader'
import { isReferenceDisabled, observeReferenceDisabled } from './tooltip-reference-disabled'

/**
 * The intent that a reader showed on a trigger before the tooltip state
 * loaded. `useTooltipState` replays it when it takes over the trigger, so the
 * first hover, focus, or click opens the tooltip as it does after the load.
 * @internal
 */
export type TooltipIntent = {
	/** A mouse or pen hover that is still on the trigger, and the time that it started. */
	hover: { at: number; event: MouseEvent } | null
	/** A keyboard focus that is still on the trigger. */
	focus: FocusEvent | null
	/** The click that opened a `trigger="click"` tooltip, until a second click closes it. */
	click: MouseEvent | null
	/** The trigger turned enabled under a mouse or pen hover, which opens the tooltip at once. */
	reenabled: boolean
	/** The `pointerType` of the last pointer event on the trigger, or `null` before the first. */
	pointer: string | null
}

/** The options that the listeners read at the time of each event. */
type IntentOptions = { enabled: boolean; trigger: 'hover' | 'click' }

/** The pointer types that a hover trigger takes, as the `mouseOnly` option of `useHover` reads them. */
const MOUSE_LIKE = new Set(['mouse', 'pen', ''])

/**
 * Whether a hover opens the tooltip, from the `pointerType` of the last pointer
 * event on the trigger. A mouse or a pen opens it, and a touch does not. When
 * no pointer event came, a mouse rests on a node that mounted under it.
 * @internal
 */
export function hoverOpens(pointer: string | null): boolean {
	return pointer === null || MOUSE_LIKE.has(pointer)
}

/**
 * Whether a trigger that turns enabled under the pointer opens its tooltip
 * again. Only a hover tooltip opens, and only for a mouse or pen. A touch
 * browser keeps `:hover` on the node that a tap hits, so the type of the last
 * pointer event decides, not `:hover` ({@link hoverOpens}).
 * @internal
 */
export function reopensOnEnable(options: IntentOptions, pointer: string | null): boolean {
	return options.enabled && options.trigger === 'hover' && hoverOpens(pointer)
}

/**
 * The open state on screen. `held` is the `open` prop, which shows the tooltip
 * open over the state that hover, focus, and click ask for (`requested`). A
 * trigger that matches `:disabled` releases the hold, and a disabled tooltip
 * never opens. `useTooltipState` and the root of a tooltip that mounted before
 * the load both use this rule.
 * @internal
 */
export function isTooltipOpen(
	enabled: boolean,
	held: boolean,
	requested: boolean,
	heldDisabled: boolean,
): boolean {
	const heldOpen = held && !heldDisabled

	return enabled && (heldOpen || requested)
}

/** The nodes that take a typed key, as `isTypeableElement` of Floating UI reads them. */
const TYPEABLE =
	'input:not([type="hidden"]):not([disabled]),[contenteditable]:not([contenteditable="false"]),textarea:not([disabled])'

function createIntent(): TooltipIntent {
	return { hover: null, focus: null, click: null, reenabled: false, pointer: null }
}

function clearIntent(intent: TooltipIntent): void {
	intent.hover = null
	intent.focus = null
	intent.click = null
	intent.reenabled = false
}

/**
 * Whether the browser is Safari on a Mac. Safari there does not match
 * `:focus-visible` for a focus that comes from outside the document, so the
 * focus gate reads the last input instead, as `useFocus` of Floating UI does.
 */
function isMacSafari(): boolean {
	const platform =
		(navigator as { userAgentData?: { platform?: string } }).userAgentData?.platform ??
		navigator.platform

	return (
		platform.toLowerCase().startsWith('mac') &&
		!navigator.maxTouchPoints &&
		/apple/i.test(navigator.vendor)
	)
}

/**
 * Whether the last input on the page was a touch press. A focus then does not
 * open a tooltip, because a touch screen shows no tooltip for a tap. The
 * `:focus-visible` gate does not stop it: WebKit on iOS gives a tapped button
 * no focus, so it matches `:focus-visible` on a focus that a script gives, such
 * as the return of focus to the trigger of a dialog that closes.
 * @internal
 */
export function lastInputWasTouch(): boolean {
	return lastInput() === 'touch'
}

/**
 * Whether a focus opens the tooltip. The gate is the `visibleOnly` gate of
 * `useFocus`: a keyboard focus opens it, and the focus that a tap or a click
 * gives a button does not. A focus after a touch press does not open it either
 * ({@link lastInputWasTouch}).
 */
function focusOpens(event: FocusEvent): boolean {
	if (lastInputWasTouch()) return false

	const target = event.target

	if (!(target instanceof Element)) return true

	if (isMacSafari() && !event.relatedTarget)
		return lastInput() === null || lastInput() === 'keyboard' || target.matches(TYPEABLE)

	try {
		return target.matches(':focus-visible')
	} catch {
		return true
	}
}

/**
 * Adds the native listeners of a trigger that has no tooltip state yet. A
 * hover, a focus, or a click starts the load of the state module and calls
 * `onIntent`. The listeners also record the intent that the state replays.
 * They keep the gates of the interaction hooks of Floating UI, so they record
 * only an intent that would open the tooltip. The focus listeners are on the
 * root node of the trigger (its document or its shadow root), so they do not
 * make an SVG trigger a Tab stop.
 *
 * @returns A function that removes the listeners.
 */
function listenForIntent(
	node: HTMLElement,
	intent: TooltipIntent,
	readOptions: () => IntentOptions,
	onIntent: () => void,
): () => void {
	const doc = node.ownerDocument

	// The document or the shadow root of the trigger. In a shadow tree, the
	// document gets the shadow host as the target of a focus and as its active
	// element, so the focus listeners and the reads of the focus use the root.
	const root = node.getRootNode() as Node & DocumentOrShadowRoot

	const start = () => {
		void tooltipBody.load()

		onIntent()
	}

	const win = doc.defaultView ?? window

	// As the `blockFocusRef` of `useFocus`: a trigger that has focus when the
	// window loses focus does not open when the window gets focus again.
	let blockFocus = false

	let disabled = isReferenceDisabled(node)

	const pending = () => intent.hover !== null || intent.focus !== null || intent.click !== null

	const onPointerDown = (event: PointerEvent) => {
		intent.pointer = event.pointerType
	}

	const onPointerEnter = (event: PointerEvent) => {
		start()

		intent.pointer = event.pointerType

		const { enabled, trigger } = readOptions()

		if (!enabled || trigger !== 'hover' || !MOUSE_LIKE.has(event.pointerType)) return

		intent.hover = {
			at: performance.now(),
			event: new MouseEvent('mouseenter', { clientX: event.clientX, clientY: event.clientY }),
		}
	}

	const onPointerLeave = () => {
		intent.hover = null

		blockFocus = false
	}

	// The focus listeners are on the root of the trigger, in the capture phase,
	// and read only a focus on the trigger or in it. Blink makes an SVG element
	// with a focus listener of its own a Tab stop, also with no `tabindex`. When
	// the state removes that listener, the focused element loses its focus to
	// `body`.
	const onTrigger = (event: FocusEvent) =>
		event.target instanceof Node && node.contains(event.target)

	const onFocusIn = (event: FocusEvent) => {
		if (!onTrigger(event)) return

		start()

		if (!readOptions().enabled || blockFocus || !focusOpens(event)) return

		intent.focus = event
	}

	const onFocusOut = (event: FocusEvent) => {
		if (!onTrigger(event)) return

		blockFocus = false

		// As `useFocus`, after the window blur: focus that leaves the page keeps
		// the tooltip, and focus that leaves the trigger closes it.
		win.setTimeout(() => {
			if (node.contains(root.activeElement)) return

			intent.focus = null

			intent.click = null
		})
	}

	const onClick = (event: MouseEvent) => {
		start()

		const { enabled, trigger } = readOptions()

		if (!enabled || trigger !== 'click') return

		// As `useClick` with `stickIfOpen`: a second click closes only a tooltip
		// that a click opened. A click on a tooltip that focus opened keeps it.
		if (intent.click) clearIntent(intent)
		else intent.click = event
	}

	// As the Escape of `useFloatingDismissal`: the key dismisses the tooltip
	// that focus or a click opens, and focus that stays does not open it again.
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || hasBrowserModifier(event)) return

		if (event.defaultPrevented || isComposing(event)) return

		intent.focus = null

		intent.click = null
	}

	const onWindowBlur = () => {
		if (!pending() && node === root.activeElement) blockFocus = true
	}

	const stopObserver = observeReferenceDisabled(node, () => {
		const next = isReferenceDisabled(node)

		if (
			disabled &&
			!next &&
			reopensOnEnable(readOptions(), intent.pointer) &&
			node.matches(':hover')
		) {
			intent.reenabled = true

			start()
		}

		disabled = next
	})

	const listening = new AbortController()

	const { signal } = listening

	node.addEventListener('pointerenter', onPointerEnter, { signal })
	node.addEventListener('pointerdown', onPointerDown, { signal })
	node.addEventListener('pointerleave', onPointerLeave, { signal })
	// The type of a root node maps no event name to its event type.
	root.addEventListener('focusin', onFocusIn as EventListener, { capture: true, signal })
	root.addEventListener('focusout', onFocusOut as EventListener, { capture: true, signal })
	node.addEventListener('click', onClick, { signal })
	node.addEventListener('keydown', onKeyDown, { signal })
	win.addEventListener('blur', onWindowBlur, { signal })

	return () => {
		stopObserver()

		listening.abort()
	}
}

/**
 * The first state of a {@link Tooltip} trigger, before the tooltip state
 * starts. It holds no Floating UI. Native listeners on the trigger start the
 * load of the state module on a hover, a focus, or a click, and record the
 * intent. `useTooltipState` takes the intent when it takes over the trigger.
 *
 * @param options - `enabled` and `trigger` gate the recorded intent. `held` is
 * the `open` prop, which starts the state at once.
 * @returns `setReference`, which the trigger calls with its node, `takeIntent`,
 * which removes the listeners and gives the recorded intent, and `started`,
 * which is true after the first hover, focus, or click on the trigger, or
 * after `open` holds an enabled tooltip. It stays true after that.
 * @internal
 */
export function useTooltipIntent(options: IntentOptions & { held?: boolean }) {
	// The listeners read the newest options when an event comes.
	const readOptions = useStableEvent(() => options)

	const intentRef = useRef<TooltipIntent>(createIntent())

	const stopRef = useRef<(() => void) | null>(null)

	// The tooltip state starts on the first intent, or when `open` holds the
	// tooltip. A closed tooltip thus does no work when the module loads in idle
	// time. The value stays true after that, so the value that the state gave
	// does not go stale.
	const [started, setStarted] = useState(false)

	if (!started && options.enabled && options.held) setStarted(true)

	const onIntent = useCallback(() => setStarted(true), [])

	const setReference = useCallback(
		(node: HTMLElement | null) => {
			stopRef.current?.()

			stopRef.current = null

			// A new node starts a new intent. The pointer type stays through a clear,
			// because it tells which pointer is on the node.
			intentRef.current = createIntent()

			if (node) stopRef.current = listenForIntent(node, intentRef.current, readOptions, onIntent)
		},
		[readOptions, onIntent],
	)

	const takeIntent = useCallback((): TooltipIntent => {
		stopRef.current?.()

		stopRef.current = null

		const intent = { ...intentRef.current }

		clearIntent(intentRef.current)

		return intent
	}, [])

	// A tooltip that turns off forgets the intent, as it closes an open one.
	useEffect(() => {
		if (!options.enabled) clearIntent(intentRef.current)
	}, [options.enabled])

	useEffect(
		() => () => {
			stopRef.current?.()
		},
		[],
	)

	return { setReference, takeIntent, started }
}
