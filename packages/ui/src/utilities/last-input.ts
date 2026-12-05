/** The last input on the page: the pointer type of a press, or `keyboard`. */
let current: string | null = null

/**
 * The event of the last press or key on the page, or `null` before the first
 * one and after a scroll of the wheel.
 */
let currentEvent: Event | null = null

/** Whether the press of {@link currentEvent} is still down. */
let held = false

function recordPress(event: PointerEvent) {
	current = event.pointerType

	currentEvent = event

	held = true
}

function recordRelease() {
	held = false
}

function recordKey(event: KeyboardEvent) {
	current = 'keyboard'

	currentEvent = event
}

/**
 * Records a click that no press started: the click of `Enter` on a link, or
 * the `click()` of a script, such as a list that activates its active row. The
 * click of a press is the same input as the press.
 */
function recordClick(event: MouseEvent) {
	if (event.detail === 0) currentEvent = event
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

	window.addEventListener('keydown', recordKey, options)

	window.addEventListener('click', recordClick, options)

	window.addEventListener('wheel', recordWheel, options)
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
 * The event of the last press or key on the page, and whether its press is
 * still down. A click with no press, such as `Enter` on a link, is a key
 * input. The event is `null` before the first input, and after a scroll of the
 * wheel.
 *
 * @internal
 */
export function lastInputEvent(): { event: Event | null; held: boolean } {
	return { event: currentEvent, held }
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

	held = false
}
