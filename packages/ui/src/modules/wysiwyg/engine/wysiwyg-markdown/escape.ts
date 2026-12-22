/**
 * The destination of a link. The reader removes the backslash before each
 * punctuation character of a destination or a title, and then decodes its
 * references, so each backslash takes an escape, and so does each `&` that
 * starts a reference. A destination with white space, a parenthesis, or an
 * angle bracket goes in angle brackets, where an angle bracket and a
 * parenthesis take an escape too. A backtick takes an escape, and so does a
 * parenthesis or an angle bracket of a title. Else `marked` can skip a code
 * span, a link, or HTML that starts in the destination or the title. The text
 * after the link then shows its syntax.
 *
 * @internal
 */
export function destination(href: string): string {
	const text = keepReferences(href)

	return /[\s()<>]/.test(text)
		? `<${text.replace(/[\\<>()`]/g, '\\$&')}>`
		: text.replace(/[\\`]/g, '\\$&')
}

/**
 * A text with each `&` that starts a reference as `&amp;`, so the reader
 * decodes it to the `&`. A backslash does not keep a reference in a
 * destination or a title, because the reader removes it first.
 *
 * @internal
 */
export function keepReferences(text: string): string {
	return text.replace(/&(?=#?\w+;)/g, '&amp;')
}

/**
 * The characters that take an escape in each text. Each rule of this file ends
 * its match at the character that takes the escape.
 *
 * @internal
 */
const SYNTAX = [
	// A `<` can open HTML or an autolink, such as an email address that a
	// code span ends, and the text after it can be in the next node.
	/[\\`*[\]~<]/g,
	/&(?=#?\w+;)/g,
	// An underscore inside a word does not open emphasis, so only one at the
	// edge of a word needs the escape.
	/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu,
]

/**
 * Out of a link, the reader links a bare URL, a `www.` address, and an email
 * address, so each takes an escape where it starts. In the text of a link, the
 * reader links none of them.
 *
 * @internal
 */
const ADDRESSES = [/:(?=\/\/)/g, /www\./g, /@(?=[\w-]+(?:\.[\w-]*[A-Za-z0-9])+)/g]

/**
 * The reader can read `\[a\](b)` in the text of a link as a link in it, and
 * then the outer link is text.
 *
 * @internal
 */
const LINK_SYNTAX = [/[()]/g]

/** The block markers at the start of a line. @internal */
const MARKERS = [
	/^[ \t]*(?:[>|]|:(?=-)|#(?=#{0,5}(?:\s|$))|\+(?=\s|$)|=(?==*(?:\s|$))|-(?=-*(?:[\s:|]|$)))/g,
	/^[ \t]*\d{1,9}[.)](?=\s|$)/g,
]

/**
 * Plain text with each character that would read as Markdown escaped, as the
 * written form of each of its characters. At the start of a line, a block
 * marker, such as `#`, `>`, `-`, or `1.`, is escaped too. So is a run of `-` or
 * `=`, because after a line break it can underline the line before it as a
 * heading, or make a rule. A `|`, and a `:` or a run of `-` before a `:` or a
 * `|`, take an escape too. After a line break, each can start the delimiter row
 * of a table.
 *
 * Whitespace at the start of a line goes, so its written form is empty. A
 * message does not show it, and no escape keeps it: before a marker, it lets
 * the marker count, and four spaces or a tab make a code block.
 *
 * @internal
 */
export function escapeText(text: string, lineStart: boolean, link: boolean): string[] {
	const source = text.replace(/\n/g, ' ')

	const out = source.split('')

	const rules = [...SYNTAX, ...(link ? LINK_SYNTAX : ADDRESSES), ...(lineStart ? MARKERS : [])]

	for (const rule of rules) {
		for (const match of source.matchAll(rule)) {
			const at = match.index + match[0].length - 1

			out[at] = `\\${source[at]}`
		}
	}

	if (lineStart) out.fill('', 0, source.search(/[^ \t]|$/))

	return out
}
