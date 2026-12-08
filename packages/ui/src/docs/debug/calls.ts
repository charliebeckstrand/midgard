// The script calls that scroll the page or move the focus. Nothing else tells
// which code moved the focus or scrolled, and a bug of the focus or of the
// scroll often comes from such a call. Each call writes one console line with
// its target and the first frames of its caller, such as
// `[calls] focus button "Save" from saveProfile (profile.tsx:41:7)`.

const CALLS: readonly [object, string][] = [
	[window, 'scrollTo'],
	[window, 'scrollBy'],
	[window, 'scroll'],
	[Element.prototype, 'scrollTo'],
	[Element.prototype, 'scrollBy'],
	[Element.prototype, 'scroll'],
	[Element.prototype, 'scrollIntoView'],
	[HTMLElement.prototype, 'focus'],
	[HTMLElement.prototype, 'blur'],
]

/** The most characters of the text of a target. */
const TEXT_LENGTH = 40

/**
 * A short name of the target of a call: its tag, its slot, and its id, its
 * label, or a short text, such as `button "Save"` or `div[sidebar-body]`. A
 * text longer than {@link TEXT_LENGTH} names a region, not a control, so it
 * goes out. The window is `window`.
 */
export function describeTarget(target: unknown): string {
	if (!(target instanceof Element)) return 'window'

	const slot = target.getAttribute('data-slot')

	const tag = `${target.tagName.toLowerCase()}${slot ? `[${slot}]` : ''}`

	if (target.id) return `${tag}#${target.id}`

	const name = (target.getAttribute('aria-label') ?? target.textContent ?? '')
		.replace(/\s+/g, ' ')
		.trim()

	return name && name.length <= TEXT_LENGTH ? `${tag} "${name}"` : tag
}

/**
 * The frames of the caller: each frame of the stack after the patch, with
 * each URL cut to its file name. A V8 stack starts with the line of the error,
 * and a WebKit or a Gecko stack starts with the first frame.
 */
export function readCaller(stack: string | undefined): string[] {
	const lines = (stack ?? '').split('\n')

	const frames = lines[0]?.startsWith('Error') ? lines.slice(1) : lines

	return frames
		.slice(1)
		.map((frame) =>
			frame
				.trim()
				.replace(/^at /, '')
				.replace(/https?:\/\/[^\s)]*\//g, ''),
		)
		.filter(Boolean)
}

/**
 * Replaces each method that scrolls or moves the focus with one that writes a
 * console line, then calls the method. It returns the function that puts the
 * methods back.
 */
export function watchCalls(): () => void {
	const stops = CALLS.map(([owner, name]) => {
		const original: unknown = Reflect.get(owner, name)

		if (typeof original !== 'function') return () => {}

		Reflect.set(owner, name, function (this: unknown, ...args: unknown[]) {
			const caller = readCaller(new Error().stack)

			console.debug(
				`[calls] ${name} ${describeTarget(this)}${args.length > 0 ? ` ${JSON.stringify(args)}` : ''} from ${caller.slice(0, 2).join(' < ')}`,
			)

			return Reflect.apply(original, this, args)
		})

		return () => Reflect.set(owner, name, original)
	})

	return () => {
		for (const stop of stops) stop()
	}
}
