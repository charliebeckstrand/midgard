import { watchAbandonedTouches } from './abandoned-touch'

/** The last input on the page: the pointer type of a press, or `keyboard`. */
let current: string | null = null

/**
 * The event of the last press or key on the page, or `null` before the first
 * one and after a scroll of the wheel.
 */
let currentEvent: Event | null = null

/**
 * The path of the last press, from its target to the window. A wheel does not
 * clear it, so the click of a press that a wheel interrupts is still its
 * click ({@link clickOfPress}).
 */
let pressPath: readonly EventTarget[] = []

/**
 * The target of the last key: the element that had the focus when the reader
 * pressed it. A press, and a click that is not part of the key, clear it. Thus
 * it names only the key of the last input, also after the click that a
 * handler of that key gives.
 */
let keyTarget: EventTarget | null = null

/** Whether the press of {@link currentEvent} is still down. */
let held = false

/** The `pointerId` of the last press. */
let pressPointer: number | null = null

/**
 * The element that captured the pointer of the last press away from its
 * target, or `null`. The host of a drag does this. The drag can change the
 * element under the pointer, and the browser can then send the click of the
 * release to an element in the host that is not on the path of the press. A
 * finger has an implicit capture on the element that it pressed, which is
 * not such a capture.
 */
let captureTarget: EventTarget | null = null

/**
 * Whether {@link currentEvent} is a repeat of a held key, or a click that the
 * handler of that repeat gives.
 */
let repeat = false

function recordPress(event: PointerEvent) {
	current = event.pointerType

	currentEvent = event

	pressPath = event.composedPath()

	keyTarget = null

	held = true

	pressPointer = event.pointerId

	captureTarget = null

	repeat = false
}

/** The end of a different pointer, such as a second finger, does not end the press. */
function recordRelease(event: PointerEvent) {
	if (event.pointerId === pressPointer) held = false
}

function recordCapture(event: PointerEvent) {
	if (event.pointerId === pressPointer && event.target !== pressPath[0]) {
		captureTarget = event.target
	}
}

function recordKey(event: KeyboardEvent) {
	current = 'keyboard'

	currentEvent = event

	keyTarget = event.target

	repeat = event.repeat
}

/**
 * Whether `event` is the click of the last press. The click of a press goes to
 * an element on the path of the press: its target, or an element around it
 * when the pointer moved, when the target left the document, or when that
 * element captured the pointer. A browser hit-tests the click of a tap at the
 * finger, so the click of a short drag goes to the element that is now under
 * the finger. Thus a click in the element that captured the pointer away from
 * the target is also the click of the press ({@link captureTarget}). A phone
 * can move the click of a tap to a control near the finger, such as an item at
 * the edge of a Segment, while the press stays on the element under the
 * finger. That click is a different input.
 */
function clickOfPress(event: MouseEvent): boolean {
	const { target } = event

	if (event.detail === 0 || target === null) return false

	return (
		pressPath.includes(target) ||
		(captureTarget instanceof Node && target instanceof Node && captureTarget.contains(target))
	)
}

/**
 * Records a click that is not the click of the last press: the click of
 * `Enter` on a link, the `click()` of a script, such as a list that activates
 * its active row, or a click that a phone moved from the press to a control
 * near it ({@link clickOfPress}). The click of a press is the same input as
 * the press. A click that a handler of a key repeat gives while the key event
 * dispatches is a repeat too.
 */
function recordClick(event: MouseEvent) {
	if (clickOfPress(event)) return

	// A click that a handler of the key gives while the key event dispatches is
	// part of that key. Each other click is an input of its own.
	const key =
		currentEvent instanceof KeyboardEvent && currentEvent.eventPhase !== Event.NONE
			? currentEvent
			: null

	repeat = key?.repeat ?? false

	if (key === null) keyTarget = null

	currentEvent = event
}

/**
 * Forgets the event of the last input: a wheel scrolls the page, and acts on
 * no control. A change that the scroll makes, such as a new current page of
 * a document, is then not an action of the press before it.
 */
function recordWheel() {
	currentEvent = null
}

/**
 * Records the last input on the page. The press that opens an overlay, or that
 * mounts a tooltip trigger, comes before the reader of the value mounts, so the
 * listeners attach once, when the module loads, and stay for the life of the
 * page. They listen in the capture phase, so a handler that stops the event
 * does not hide it.
 */
function watchInput() {
	if (typeof window === 'undefined') return

	const options = { capture: true, passive: true }

	window.addEventListener('pointerdown', recordPress, options)

	window.addEventListener('pointerup', recordRelease, options)

	window.addEventListener('pointercancel', recordRelease, options)

	window.addEventListener('gotpointercapture', recordCapture, options)

	window.addEventListener('keydown', recordKey, options)

	window.addEventListener('click', recordClick, options)

	window.addEventListener('wheel', recordWheel, options)

	// A touch that the browser leaves with no end would keep its press held.
	watchAbandonedTouches()
}

watchInput()

/**
 * The last input on the page: the `pointerType` of the last press, `keyboard`
 * for a key press, or `null` before the first input.
 *
 * @internal
 */
export function lastInput(): string | null {
	return current
}

/**
 * Whether the last input on the page is a press of a pointer. A key press is
 * the other input, and before the first input the answer is `false`.
 *
 * @internal
 */
export function lastInputIsPointer(): boolean {
	return current !== null && current !== 'keyboard'
}

/**
 * Whether the last press of a pointer landed in `element`. A later key or click
 * does not clear it.
 *
 * @internal
 */
export function lastPressWithin(element: Element): boolean {
	return pressPath.includes(element)
}

/**
 * The event of the last press or key on the page, whether its press is still
 * down, and whether it is a repeat of a held key. A click with no press, such
 * as `Enter` on a link, is a key input. A click that a phone moved from its
 * press to a control near the finger is an input of its own, unless the
 * click goes into an element that captured the pointer of the press. The event is
 * `null` before the first input, and after a scroll of the wheel.
 *
 * @internal
 */
export function lastInputEvent(): { event: Event | null; held: boolean; repeat: boolean } {
	return { event: currentEvent, held, repeat }
}

/**
 * The element that had the focus at the key of the last input, or `null` when
 * the last input is not a key, or before the first input. A click that a
 * handler of the key gives while the key event dispatches, such as a list that
 * selects its focused item, keeps the target of the key. Each other click
 * clears it.
 *
 * @internal
 */
export function lastKeyTarget(): EventTarget | null {
	return keyTarget
}

/**
 * Test-only: forgets the last input, so the next case starts as a page with no
 * input since the module loaded.
 *
 * @internal
 */
export function __resetLastInput(): void {
	current = null

	currentEvent = null

	pressPath = []

	keyTarget = null

	held = false

	pressPointer = null

	captureTarget = null

	repeat = false
}
