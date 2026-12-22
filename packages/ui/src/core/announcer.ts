/** Options for {@link announce}. */
export type AnnounceOptions = {
	/**
	 * Announce assertively (interrupts the user) rather than politely.
	 * @defaultValue false
	 */
	assertive?: boolean
}

// One pair of visually-hidden live regions for the whole app, created lazily on
// first announce and shared via module scope.
let politeRegion: HTMLElement | null = null

let assertiveRegion: HTMLElement | null = null

// The text that waits for the first write to a new region, by region. The browser adds a
// new region to the accessibility tree in its next rendering update. Text that lands before
// that update reaches a screen reader together with the region, and the region does not
// speak it.
const firstWrites = new Map<HTMLElement, string>()

// The write that waits for its microtask, by region: the text that the region showed before
// the write, and the text to write.
const pendingWrites = new Map<HTMLElement, { shown: string; text: string }>()

/**
 * The time from the paint after a new region to its first write. VoiceOver in Safari can
 * miss text that lands sooner. React Aria's `LiveAnnouncer` waits this long for that reason.
 */
export const FIRST_WRITE_DELAY_MS = 100

function createRegion(assertive: boolean): HTMLElement {
	const el = document.createElement('div')

	el.setAttribute('role', assertive ? 'alert' : 'status')
	el.setAttribute('aria-live', assertive ? 'assertive' : 'polite')

	el.setAttribute('aria-atomic', 'true')
	el.setAttribute('data-slot', 'live-region')

	el.className = 'sr-only'

	document.body.appendChild(el)

	return el
}

function region(assertive: boolean): HTMLElement {
	if (assertive) {
		assertiveRegion ??= createRegion(true)

		return assertiveRegion
	}

	politeRegion ??= createRegion(false)

	return politeRegion
}

/**
 * Imperative screen-reader announcement. Sends `message` to a visually-hidden
 * `aria-live` region appended to `document.body`, lazily created on first use
 * and shared process-wide. The first message waits for the next paint after
 * the region is created, and then 100ms, so that the region is in the
 * accessibility tree before the text lands. Use it for one-off, event-driven
 * feedback with no natural focus or DOM home, such as "Copied" or "Tag added".
 * To narrate a changing value, prefer the declarative `useA11yAnnouncements`.
 * No-op during SSR and for empty messages.
 *
 * @remarks
 * A message equal to the region text before the write that waits gets a trailing
 * no-break space (`U+00A0`), so that the repeat is a real change of text. The
 * write waits for a microtask, and of two messages before it runs, the region
 * shows the last. A read of the region text must allow for this suffix.
 */
export function announce(message: string, { assertive = false }: AnnounceOptions = {}): void {
	if (typeof document === 'undefined' || !message) return

	const created = (assertive ? assertiveRegion : politeRegion) === null

	const node = region(assertive)

	if (created) {
		// A timer that a frame callback starts runs after that frame paints.
		requestAnimationFrame(() => {
			// A reset before the frame dropped the text. Without this check, the frame would put
			// its timer on the clock of the next test case.
			if (!firstWrites.has(node)) return

			setTimeout(() => {
				const text = firstWrites.get(node)

				firstWrites.delete(node)

				if (text !== undefined) node.textContent = text
			}, FIRST_WRITE_DELAY_MS)
		})
	}

	// Until the first write, each message replaces the waiting text, as two writes in one task
	// do.
	if (firstWrites.has(node) || created) {
		firstWrites.set(node, message)

		return
	}

	// A live region speaks only a real change of text. The clear and the set run in one task,
	// so the region shows no empty state between them. Thus a repeat of the text that the
	// region showed before the write that waits gets a trailing no-break space, which screen
	// readers do not speak. The repeat after that writes the plain text again. A second message
	// before the microtask replaces the text that waits, and compares with the same shown text.
	const pending = pendingWrites.get(node)

	const shown = pending ? pending.shown : (node.textContent ?? '')

	const text = shown === message ? `${message}\u00A0` : message

	if (pending) {
		pending.text = text

		return
	}

	pendingWrites.set(node, { shown, text })

	node.textContent = ''

	queueMicrotask(() => {
		const write = pendingWrites.get(node)

		pendingWrites.delete(node)

		if (write) node.textContent = write.text
	})
}

/** Test-only: removes the injected regions. */
export function __resetAnnouncer(): void {
	politeRegion?.remove()
	assertiveRegion?.remove()

	politeRegion = null
	assertiveRegion = null

	firstWrites.clear()
	pendingWrites.clear()
}
