// @vitest-environment node
import { fc, test } from '@fast-check/vitest'
import type { Mark, Node } from 'prosemirror-model'
import { describe, expect } from 'vitest'
import { parseMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/parse'
import { serializeMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/serialize'
import { schema } from '../../modules/wysiwyg/engine/wysiwyg-schema'

const { nodes, marks } = schema

/** Characters and words that Markdown can read as syntax, and plain ones. */
const PIECES = [
	'a',
	'b',
	'1',
	' ',
	'\t',
	'*',
	'_',
	'~',
	'`',
	'[',
	']',
	'(',
	')',
	'<',
	'>',
	'#',
	'!',
	'&',
	'\\',
	'-',
	'=',
	'+',
	'.',
	':',
	'|',
	'"',
	'é',
	'amp;',
	'https://x.io',
	'www.x.io',
	'@x.io',
]

const text = (maxLength = 6) =>
	fc.array(fc.constantFrom(...PIECES), { minLength: 1, maxLength }).map((each) => each.join(''))

const link = fc
	.record({
		href: fc.oneof(fc.constantFrom('https://x.io', 'https://x.io/a_(b)', '/a', '#top'), text(4)),
		title: fc.option(text(3), { nil: null }),
	})
	.map((attrs) => marks.link.create(attrs))

const EMPHASIS = [marks.strong, marks.em, marks.strike]

/**
 * The marks of an inline node: a link, an emphasis mark, and a code mark, each
 * or none. A `range` mark does not go into the Markdown.
 */
const markSet = fc
	.record({
		link: fc.option(link, { nil: undefined, freq: 4 }),
		emphasis: fc.option(fc.constantFrom(...EMPHASIS), { nil: undefined, freq: 2 }),
		code: fc.boolean(),
	})
	.map(({ link, emphasis, code }) =>
		[link, emphasis?.create(), code ? marks.code.create() : undefined].filter(
			(mark): mark is Mark => mark !== undefined,
		),
	)

/**
 * A text node with its marks, as Markdown can write it.
 *
 * CommonMark does not count a delimiter that has punctuation on its inner side
 * and a letter on its outer side, such as the delimiters of `*`a`*b` and of
 * `**a.**b`. Thus the text of an emphasis mark starts and ends with a letter
 * and has a space on each side, and it holds no code mark. The reader also
 * does not read `***a* b *c***` correctly, so a node takes one emphasis mark.
 *
 * The reader does not find the text of a link that holds a code span with a
 * backtick in it, so the code in a link holds no backtick. A `]` in the code
 * of a link at the start of a paragraph can end the label of a link
 * reference definition, so the code in a link holds no `]`.
 */
function textNode(content: string, set: readonly Mark[]): Node {
	const has = (type: (typeof marks)[keyof typeof marks]) => set.some((mark) => mark.type === type)

	if (EMPHASIS.some(has)) {
		return schema.text(
			` a${content}a `,
			set.filter((mark) => mark.type !== marks.code),
		)
	}

	if (has(marks.link) && has(marks.code)) {
		return schema.text(content.replace(/[`\]]/g, '') || 'a', set)
	}

	return schema.text(content, set)
}

/**
 * An inline node. A `raw_inline` atom is an image: the reader starts an HTML
 * block in a list item at a line that starts with a tag, so a tag does not
 * read back after a line break there.
 */
const inlineNode = (breaks: boolean): fc.Arbitrary<Node> =>
	fc.oneof(
		{ weight: 8, arbitrary: fc.tuple(text(), markSet).map(([t, m]) => textNode(t, m)) },
		{
			weight: breaks ? 1 : 0,
			arbitrary: markSet.map((m) => nodes.hard_break.create(null, null, m)),
		},
		{
			weight: 1,
			arbitrary: fc.constant(nodes.raw_inline.create({ source: '![a](https://x.io/a.png)' })),
		},
	)

/**
 * The inline content with no white space at its end, before the line breaks
 * at its end. The serializer keeps white space at the end of a paragraph, so
 * a draft keeps a space that a person types, but the reader removes it at
 * the end of a list.
 */
function settle(content: readonly Node[]): Node[] {
	const out = [...content]

	const breaks: Node[] = []

	for (let last = out.at(-1); last; last = out.at(-1)) {
		if (last.type === nodes.hard_break) {
			breaks.unshift(last)
		} else if (last.isText && !marks.code.isInSet(last.marks) && /\s$/.test(last.text ?? '')) {
			const text = (last.text ?? '').trimEnd()

			out.pop()

			if (text) out.push(schema.text(text, last.marks))

			continue
		} else break

		out.pop()
	}

	return [...out, ...breaks]
}

const inlines = (breaks: boolean) =>
	fc.array(inlineNode(breaks), { minLength: 1, maxLength: 5 }).map(settle)

const paragraph = inlines(true).map((content) => nodes.paragraph.create(null, content))

const heading = fc
	.tuple(fc.integer({ min: 1, max: 6 }), inlines(false))
	.map(([level, content]) => nodes.heading.create({ level }, content))

/**
 * A code block. The reader turns a tab at the start of a code line in a list
 * item into spaces, so the code holds no tab.
 */
const codeBlock = fc
	.tuple(
		fc.constantFrom('', 'ts', 'c++'),
		fc
			.array(fc.constantFrom('a', ' ', '`', '\n', '~', '#'), { minLength: 1, maxLength: 8 })
			.map((each) => each.join('')),
	)
	.map(([lang, code]) => nodes.code_block.create({ lang }, schema.text(code)))

/** A `raw` block: a table, HTML, or a task list. */
const raw = fc
	.constantFrom('| a |\n| --- |\n| b |', '<div>\nx\n</div>', '- [ ] a task')
	.map((source) => nodes.raw.create({ source }))

const { block } = fc.letrec<{ block: Node }>((tie) => ({
	block: fc.oneof(
		{ depthSize: 'small', withCrossShrink: true },
		paragraph,
		heading,
		codeBlock,
		fc.constant(nodes.horizontal_rule.create()),
		raw,
		fc
			.array(tie('block'), { minLength: 1, maxLength: 3 })
			.map((content) => nodes.blockquote.create(null, content)),
		fc
			.tuple(
				fc.boolean(),
				fc.option(fc.integer({ min: 0, max: 12 }), { nil: undefined }),
				fc.array(fc.tuple(paragraph, fc.array(tie('block'), { maxLength: 2 })), {
					minLength: 1,
					maxLength: 3,
				}),
			)
			.map(([tight, start, items]) => {
				const content = items.map(([first, rest]) => nodes.list_item.create(null, [first, ...rest]))

				return start === undefined
					? nodes.bullet_list.create({ tight }, content)
					: nodes.ordered_list.create({ start, tight }, content)
			}),
	),
}))

const doc = fc
	.array(block, { minLength: 1, maxLength: 4 })
	.map((content) => nodes.doc.create(null, content))

/** The marks of a character as a key, such as `strong+code`. */
const markKey = (set: readonly Mark[]) =>
	set
		.map((mark) =>
			mark.type === marks.link ? `link(${mark.attrs.href},${mark.attrs.title})` : mark.type.name,
		)
		.join('+')

/**
 * The inline content of a textblock that Markdown keeps: each character with
 * its marks. The serializer and the reader change the content in these ways
 * only:
 *
 * - A soft line break in a text is a space.
 * - White space has no mark but `code`, because a delimiter goes inside it.
 * - White space at the start of a line goes.
 * - White space and line breaks at the end of the block go.
 */
function inlineForm(textblock: Node): string {
	const chars: string[] = []

	textblock.forEach((child) => {
		if (child.type === nodes.hard_break) {
			chars.push('\n')

			return
		}

		if (child.type === nodes.raw_inline) {
			chars.push(`${child.attrs.source}{${markKey(child.marks)}}`)

			return
		}

		for (const char of child.text ?? '') {
			const blank = /\s/.test(char)

			const key = markKey(blank ? child.marks.filter((m) => m.type === marks.code) : child.marks)

			if (blank && key === '' && (chars.length === 0 || chars.at(-1) === '\n')) continue

			chars.push(blank ? ` {${key}}` : `${char}{${key}}`)
		}
	})

	while (chars.at(-1) === '\n' || chars.at(-1) === ' {}') chars.pop()

	return chars.join('')
}

/**
 * The blocks of a doc that Markdown keeps, one line for each textblock or
 * leaf, with the path of the containers. A block that writes nothing goes. The
 * `tight` attribute is not in the form, because the serializer writes a list
 * loose when an item cannot stay tight. Two `raw` blocks side by side, such as
 * two task lists, can read as one block.
 */
function form(doc: Node): string[] {
	const lines: string[] = []

	const walk = (node: Node, path: string) => {
		let previous: Node | null = null

		node.forEach((child) => {
			const before = lines.length

			const { tight: _, source, ...attrs } = child.attrs

			const name = `${path}/${child.type.name}${JSON.stringify(attrs)}`

			if (child.type === nodes.raw && previous?.type === nodes.raw) {
				lines[lines.length - 1] += `\n\n${source}`
			} else if (child.type === nodes.code_block) {
				if (child.textContent) lines.push(`${name}: ${child.textContent}`)
			} else if (child.isTextblock) {
				const inline = inlineForm(child)

				if (inline) lines.push(`${name}: ${inline}`)
			} else if (child.isLeaf) {
				lines.push(source === undefined ? name : `${name}: ${source}`)
			} else {
				walk(child, name)
			}

			// A block that writes nothing is not between two blocks.
			if (lines.length > before || child.type === nodes.raw) previous = child
		})
	}

	walk(doc, '')

	return lines
}

describe('wysiwyg markdown properties', () => {
	test.prop([doc], { numRuns: 1000 })('reads back each doc that it writes', (value) => {
		expect(form(parseMarkdown(serializeMarkdown(value)))).toEqual(form(value))
	})

	test.prop([doc], { numRuns: 1000 })('reaches a fixed point after one round trip', (value) => {
		const once = serializeMarkdown(value)

		expect(serializeMarkdown(parseMarkdown(once))).toBe(once)
	})
})
