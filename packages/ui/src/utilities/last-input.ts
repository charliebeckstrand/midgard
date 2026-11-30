/** The last input on the page: the pointer type of a press, or `keyboard`. */
let current: string | null = null

function recordPress(event: PointerEvent) {
	current = event.pointerType
}

function recordKey() {
	current = 'keyboard'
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

	window.addEventListener('pointerdown', recordPress, { capture: true, passive: true })

	window.addEventListener('keydown', recordKey, { capture: true, passive: true })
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
 * Whether the last input on the page was the press of a pointer: a mouse, a
 * pen, or a touch.
 *
 * @internal
 */
export function lastInputIsPointer(): boolean {
	return current !== null && current !== 'keyboard'
}

/**
 * Moves the focus to `element`, with the focus ring that the last input asks
 * for. After a press of a pointer, the element gets the focus without a ring, as
 * it does after a click. WebKit shows the ring for a focus from a script, also
 * after a tap. After a key press, or before the first input, the browser shows
 * the ring. Each focus that the library moves goes through this call, so the
 * ring follows one rule.
 *
 * @param element - The element that gets the focus. A `null` or an
 *   `undefined` element does nothing, as an optional call does.
 * @param options - The focus options, without `focusVisible`.
 * @internal
 */
export function focusFromInput(
	element: HTMLOrSVGElement | null | undefined,
	options?: Omit<FocusOptions, 'focusVisible'>,
): void {
	if (!element) return

	element.focus(lastInputIsPointer() ? { ...options, focusVisible: false } : options)
}

/**
 * Test-only: forgets the last input, so the next case starts as a page with no
 * input since the module loaded.
 *
 * @internal
 */
export function __resetLastInput(): void {
	current = null
}
