/** Whether a press is down. */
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

/**
 * Starts a press. A press can get no end, such as the drag of a finger that
 * scrolls nothing. A change that still waits then waits for the end of the new
 * press, because it moves the page under that press too.
 */
function startPress() {
	down = true
}

/** A new key also ends a press that got no end. The repeat of a held key, such as Ctrl in a Ctrl+click, does not. */
function recordKey(event: KeyboardEvent) {
	if (!event.repeat) endPress()
}

/**
 * A press lasts from its `pointerdown`, which closes an open panel, to its
 * `mouseup`. The `pointerup` does not end it, because a tap sends its
 * `mousedown`, its blur, and its `mouseup` after that event. A press whose
 * `pointerdown` a handler prevents gets no `mouseup`, so its click ends it.
 *
 * The listeners attach once, when the module loads. They know a press before
 * its blur. They listen in the capture phase, so a handler that stops the event
 * does not hide it.
 */
function watchPresses() {
	if (typeof window === 'undefined') return

	const options = { capture: true, passive: true }

	window.addEventListener('pointerdown', startPress, options)

	window.addEventListener('mouseup', endPress, options)

	window.addEventListener('click', endPress, options)

	// A scroll, and a native drag.
	window.addEventListener('pointercancel', endPress, options)

	window.addEventListener('keydown', recordKey, options)
}

watchPresses()

/**
 * Runs `run` now, or at the end of the press that is down.
 *
 * A press blurs the focused field before its release. A message that the blur
 * shows then moves the control under the pointer. The release misses that
 * control, and the browser sends it no click. Use this function for a message
 * that a blur shows or ends. Do not use it for a value that a blur commits: a
 * late value can write over a value from outside.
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
