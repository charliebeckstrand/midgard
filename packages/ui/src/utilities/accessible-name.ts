/**
 * Best-effort accessible name of a DOM element: the names of its
 * `aria-labelledby` targets, else its `aria-label`, else the name from its
 * content. For imperative reads, e.g. naming a card/column when announcing a
 * keyboard drag; not a substitute for the full accessible-name algorithm.
 *
 * @remarks `aria-labelledby` can hold a list of IDs. The names of the targets
 * that resolve join with one space, in list order. When no ID resolves, the
 * next source applies. The name of a target is its `aria-label`, else the name
 * from its content.
 *
 * The name from content is the {@link spokenText} of the element, with labels.
 * The `aria-label` of a descendant replaces its text, and an image gives its `alt`.
 * An icon button thus gets the label of its icon. A descendant that is `hidden`
 * or `aria-hidden` is left out. Such a node names something only when an
 * `aria-labelledby` names it directly.
 *
 * @internal
 */
export function accessibleName(el: Element | null): string {
	if (!el) return ''

	return ownAccessibleName(el) ?? collapse(namedText(el))
}

/**
 * The name that `el` gives itself: the names of its `aria-labelledby` targets
 * that resolve, joined with one space, else its `aria-label`. Gives `null` when
 * no ID resolves and `el` has no `aria-label`. {@link accessibleName} then uses
 * the content of `el`.
 *
 * @internal
 */
export function ownAccessibleName(el: Element): string | null {
	const ids = el.getAttribute('aria-labelledby')?.split(/\s+/).filter(Boolean) ?? []

	const targets = ids.flatMap((id) => el.ownerDocument.getElementById(id) ?? [])

	if (targets.length > 0) return collapse(targets.map(namedText).join(' '))

	return el.getAttribute('aria-label') || null
}

/**
 * The text of `node` as a screen reader speaks it: one space at each edge of a
 * descendant element whose computed `display` is not `inline` or `contents`,
 * each run of white space collapsed to one space, and the ends trimmed. Each
 * descendant element that is `hidden`, `aria-hidden`, or `display: none` is
 * left out.
 *
 * @remarks The text of two blocks joins with a space, as the accessible name
 * from content does. `textContent` joins "Changes saved" and "Your profile is
 * up to date." in two blocks into "Changes savedYour profile is up to date.".
 * Read an announcement from the DOM with this function. `node` itself is not
 * checked, so a hidden `aria-labelledby` target gives its text. The function
 * reads no `aria-label` and no `alt`, so an announcement of a toast does not
 * hold the name of its close button.
 *
 * @internal
 */
export function spokenText(node: Node): string {
	return collapse(walk(node, elementText))
}

/** `text` with each run of white space collapsed to one space, and the ends trimmed. */
const collapse = (text: string) => text.replace(/\s+/g, ' ').trim()

/** The texts of the children of `node`, joined. `read` gives the text of a child element. */
function walk(node: Node, read: (el: Element) => string): string {
	let text = ''

	for (const child of node.childNodes) {
		if (child.nodeType === Node.TEXT_NODE) text += child.textContent ?? ''
		else if (child.nodeType === Node.ELEMENT_NODE) text += visibleText(child as Element, read)
	}

	return text
}

/**
 * The text of a descendant element by `read`. A hidden element gives none, and
 * a box that is not inline gets a space at each edge.
 */
function visibleText(el: Element, read: (el: Element) => string): string {
	if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return ''

	const display = el.ownerDocument.defaultView?.getComputedStyle(el).display ?? 'inline'

	if (display === 'none') return ''

	const text = read(el)

	return display === 'inline' || display === 'contents' ? text : ` ${text} `
}

/** The text of the content of `el`. */
const elementText = (el: Element): string => walk(el, elementText)

/** The `aria-label` of `el`, else the `alt` of an image, else the named text of its content. A label is a word of its own, so spaces go around it. */
function namedText(el: Element): string {
	const label = el.getAttribute('aria-label') || (el.localName === 'img' && el.getAttribute('alt'))

	return label ? ` ${label} ` : walk(el, namedText)
}
