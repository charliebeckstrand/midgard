/** Whether a press is between its `mousedown` and its `mouseup`. */
let down = false

/** The changes that wait for the end of the press, in order. */
let waiting: (() => void)[] = []

/** Ends the press, and runs each change that waits for it. */
function endPress() {
	down = false

	const runs = waiting

	waiting = []

	for (const run of runs) run()
}

/** A new press or a key also ends a press that got no `mouseup`. */
function startPress() {
	endPress()

	down = true
}

/**
 * Follows the mouse events and not the pointer events. A tap sends its
 * `mousedown`, its blur, and its `mouseup` after its `pointerup`. The listeners
 * attach once, when the module loads, in the capture phase, so that they know a
 * press before its blur, and a handler that stops the event does not hide it.
 */
function watchPresses() {
	if (typeof window === 'undefined') return

	const options = { capture: true, passive: true }

	window.addEventListener('mousedown', startPress, options)

	window.addEventListener('mouseup', endPress, options)

	// A native drag gets no `mouseup`.
	window.addEventListener('pointercancel', endPress, options)

	window.addEventListener('keydown', endPress, options)
}

watchPresses()

/**
 * Runs `run` now, or at the end of the press that is down.
 *
 * A press blurs the focused field before its release. A message that the blur
 * shows then moves the control under the pointer. The release misses that
 * control, and the browser sends it no click. Use this function for a change of
 * a blur that can move the page.
 *
 * At a release, a browser finds the target of the click before it sends
 * `mouseup`. Thus a change at the `mouseup` can move the page, and it comes
 * before each handler of the click.
 *
 * @internal
 */
export function afterPress(run: () => void): void {
	if (down) waiting.push(run)
	else run()
}

/**
 * Test-only: forgets the press and each change that waits for it.
 *
 * @internal
 */
export function __resetPress(): void {
	down = false

	waiting = []
}
