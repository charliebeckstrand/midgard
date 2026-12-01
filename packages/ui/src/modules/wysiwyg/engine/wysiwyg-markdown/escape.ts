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
 * Plain text with each character that would read as Markdown escaped. At the
 * start of a line, a block marker, such as `#`, `>`, `-`, or `1.`, is escaped
 * too. So is a run of `-` or `=`, because after a line break it can underline
 * the line before it as a heading, or make a rule. A `|`, and a `:` or a run
 * of `-` before a `:` or a `|`, take an escape too. After a line break, each
 * can start the delimiter row of a table.
 *
 * Whitespace at the start of a line goes. A message does not show it, and no
 * escape keeps it: before a marker, it lets the marker count, and four spaces
 * or a tab make a code block.
 *
 * @internal
 */
export function escapeText(text: string, lineStart: boolean, link: boolean): string {
	let out = text
		.replace(/\n/g, ' ')
		.replace(/[\\`*[\]~]/g, '\\$&')
		// A `<` can open HTML or an autolink, such as an email address that a
		// code span ends, and the text after it can be in the next node.
		.replace(/</g, '\\<')
		.replace(/&(?=#?\w+;)/g, '\\&')
		// An underscore inside a word does not open emphasis, so only one at the
		// edge of a word needs the escape.
		.replace(/_/g, (match, at: number, all: string) =>
			isWordChar(all[at - 1]) && isWordChar(all[at + 1]) ? match : '\\_',
		)

	// The reader can read `\[a\](b)` in the text of a link as a link in it, and
	// then the outer link is text. Out of a link, the reader links a bare URL,
	// a `www.` address, and an email address, so each takes an escape where it
	// starts. In the text of a link, the reader links none of them.
	out = link
		? out.replace(/[()]/g, '\\$&')
		: out
				.replace(/:(?=\/\/)/g, '\\:')
				.replace(/www\./g, 'www\\.')
				.replace(/@(?=[\w-]+(?:\.[\w-]*[A-Za-z0-9])+)/g, '\\@')

	if (lineStart) {
		out = out
			.replace(/^[ \t]+/, '')
			.replace(/^>|^\||^:(?=-)|^(#{1,6}|\+|=+)(?=\s|$)|^-+(?=[\s:|]|$)/, '\\$&')
			.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
	}

	return out
}

/** @internal */
function isWordChar(char: string | undefined): boolean {
	return char !== undefined && /[\p{L}\p{N}]/u.test(char)
}
