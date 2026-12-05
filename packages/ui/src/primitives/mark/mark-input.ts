/** The last press or key of the reader in the document, or `null` before the first one. */
type MarkInput = { target: EventTarget | null } | null

let last: MarkInput = null

/** The count of marks that read the inputs of each document. */
const readers = new WeakMap<Document, number>()

/** The press and key events that {@link watchInput} keeps. */
const INPUT_TYPES = ['pointerdown', 'click', 'keydown']

/** Keeps the press or the key of `event` as the last input. */
function keep(event: Event) {
	last = { target: event.target }
}

/**
 * Reads each press and key of the reader in `document`, in the capture phase,
 * so the input is known before the handler of the item runs. Each mark calls
 * it as it attaches. The document keeps one set of listeners for all marks,
 * until the last mark stops. The last input stays, because the mark that
 * leaves stops before the mark that arrives reads it.
 *
 * @returns A function that stops this reader.
 * @internal
 */
export function watchInput(document: Document): () => void {
	const count = readers.get(document) ?? 0

	readers.set(document, count + 1)

	if (count === 0) {
		for (const type of INPUT_TYPES) {
			document.addEventListener(type, keep, { capture: true, passive: true })
		}
	}

	return () => {
		const rest = (readers.get(document) ?? 1) - 1

		readers.set(document, rest)

		if (rest > 0) return

		for (const type of INPUT_TYPES) document.removeEventListener(type, keep, { capture: true })
	}
}

/** The input that each scope used for a travel. */
const spent = new WeakMap<object, NonNullable<MarkInput>>()

/**
 * Whether the last press or key of the reader acted on `group`, and moved no
 * mark of `scope` before. Its target must be in the group. A change that the
 * page makes, such as a new route from a search or a link, is not an action
 * on the group.
 *
 * Each input moves the marks of a scope one time, so a later change, such as
 * a step of the history, does not travel on an old press.
 *
 * @internal
 */
export function takeInput(scope: object, group: Element): boolean {
	const input = last

	if (input === null || spent.get(scope) === input) return false

	if (!(input.target instanceof Node && group.contains(input.target))) return false

	spent.set(scope, input)

	return true
}
