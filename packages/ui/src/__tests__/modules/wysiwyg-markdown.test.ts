// @vitest-environment node

import type { Mark } from 'prosemirror-model'
import { Node } from 'prosemirror-model'
import { NodeSelection, TextSelection } from 'prosemirror-state'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '../../components/markdown'
import { parseMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/parse'
import {
	clipboardText,
	serializeMarkdown,
} from '../../modules/wysiwyg/engine/wysiwyg-markdown/serialize'
import { schema } from '../../modules/wysiwyg/engine/wysiwyg-schema'

const roundTrip = (source: string) => serializeMarkdown(parseMarkdown(source))

/** The HTML that a message renders from a source. */
const shape = (source: string) => renderToStaticMarkup(createElement(Markdown, null, source))

describe('wysiwyg markdown', () => {
	const sources = [
		'',
		'plain text',
		'**bold** and *italic* and ~~strike~~ and `code`',
		'***both*** and **a *b* c**',
		'[link](https://example.com "Title") and https://example.com',
		'line one\\\nline two',
		'> a\\\n> \\--',
		'- a\\\n  \\==',
		'# Heading\n\nText',
		'> a quote\n>\n> two',
		'- one\n- two\n  - nested',
		'1. one\n2. two',
		'3. starts at three',
		'- loose\n\n- items',
		'```ts\nconst a = 1\n```',
		'```\na\n\n```',
		'```\n\n\n```',
		'    a\n\n    b\n',
		'---',
		'- a\n  ***',
		'- a\n\n* ---',
		'# Ticket \\#',
		'| a |\n| --- |\n| b |',
		'[a]: https://example.com\n\ntext',
		'see [x][a]\n\n[a]: https://example.com "Title"',
		'- [ ] a task',
		'an ![image](https://example.com/a.png) inline',
		'text with <b>html</b>',
		'[![CI](https://x.io/b.svg)](https://x.io/ci) and **see ![a](/x.png) now**',
		'~~~js title=`x`\na\n~~~\n\ntext',
		'~~~ ~`\na ~~~~ b\n~~~\n\ntext',
		'snake_case and _em_ and 2 * 3 and a [bracket] and ~tilde',
		'# not a heading',
		'1. not a list',
		'`` code with ` tick ``',
		'`foo`\\\n`bar`',
		'a &amp; b',
		'see https://example.com. And (https://example.com/a_(b)), https://example.com?',
		'<https://example.com>x and <https://example.com.>',
		'<https://example.com>\\\nline two',
		'[a](<x\\>y>) and [b](x\\\\y "ends in \\\\") and [c](x&amp;amp;y "&amp;amp; \\"q\\"")',
	]

	it.each(sources)('renders %j as the source does', (source) => {
		expect(shape(roundTrip(source))).toEqual(shape(source))
	})

	it.each(sources)('reaches a fixed point for %j', (source) => {
		const once = roundTrip(source)

		expect(roundTrip(once)).toBe(once)
	})

	describe('a block that holds no text', () => {
		const { nodes } = schema

		const empty = () => nodes.paragraph.create()

		const item = () => nodes.list_item.create(null, empty())

		it.each([
			['a heading', nodes.heading.create({ level: 1 })],
			['a bulleted list', nodes.bullet_list.create(null, [item(), item()])],
			['a numbered list', nodes.ordered_list.create(null, item())],
			['a quote', nodes.blockquote.create(null, empty())],
			[
				'a quote of an empty list',
				nodes.blockquote.create(null, nodes.bullet_list.create(null, item())),
			],
			['a code block', nodes.code_block.create()],
		])('writes nothing for %s, so a draft of it is empty', (_, block) => {
			expect(serializeMarkdown(schema.node('doc', null, [block]))).toBe('')
		})

		it.each([
			['a paragraph', () => empty()],
			['a heading', () => nodes.heading.create({ level: 1 })],
			['a code block', () => nodes.code_block.create()],
			['a list', () => nodes.bullet_list.create(null, item())],
		])('keeps two lists apart across an empty %s', (_, between) => {
			const list = (text: string) =>
				nodes.bullet_list.create(
					null,
					nodes.list_item.create(null, nodes.paragraph.create(null, schema.text(text))),
				)

			const doc = schema.node('doc', null, [list('a'), between(), list('b')])

			expect(serializeMarkdown(doc)).toBe('- a\n\n* b')
		})

		it('keeps the marker of an empty item in a list with text', () => {
			const list = nodes.bullet_list.create(null, [
				nodes.list_item.create(null, nodes.paragraph.create(null, schema.text('a'))),
				item(),
			])

			expect(serializeMarkdown(schema.node('doc', null, [list]))).toBe('- a\n- ')
		})
	})

	it.each([
		['a definition with no use', '[a]: https://example.com', '[a]: https://example.com'],
		[
			'a used definition',
			'see [x][a]\n\n[a]: https://example.com',
			'see [x](https://example.com)\n\n[a]: https://example.com',
		],
	])('keeps %s as its source', (_, source, markdown) => {
		expect(roundTrip(source)).toBe(markdown)
	})

	it('escapes a number at the start of a line only when it can be a list marker', () => {
		expect(roundTrip('123456789\\. a')).toBe('123456789\\. a')

		expect(roundTrip('1234567890. a')).toBe('1234567890. a')

		expect(roundTrip('1\\) a')).toBe('1\\) a')
	})

	it('escapes a run of `#` at the start of a line only when it can open a heading', () => {
		expect(roundTrip('\\###### a')).toBe('\\###### a')

		expect(roundTrip('####### a')).toBe('####### a')
	})

	it.each([
		['a linked image', '[![CI](/b.svg)](/ci)', '[![CI](/b.svg)](/ci)'],
		['an image in a link', '[a ![i](/x.png) b](/u)', '[a ![i](/x.png) b](/u)'],
		['a tag in bold', '**a <b>c</b> d**', '**a <b>c</b> d**'],
		['a hard break in a heading', 'Release  \nnotes\n===', '# Release notes'],
		['a hard break in a link in a heading', '[a  \nb](/u)\n===', '# [a b](/u)'],
		['a hard break in bold in a paragraph', '**a  \nb**', '**a\\\nb**'],
		['a tag that can end a line after a break', 'a\\\n<br>', 'a\\\n<br>'],
		[
			'an atom that holds a tag on a line of its own',
			'a <!-- x\n<kbd>\ny --> b',
			'a <!-- x\n<kbd>\ny --> b',
		],
		['an atom of two lines in a heading', 'See ![a\nb](/x) now\n===', '# See ![a b](/x) now'],
		['a backtick in an info string', '~~~js `x`\na ~~~ b\n~~~', '~~~~ js `x`\na ~~~ b\n~~~~'],
	])('writes %s in its normal form', (_, source, markdown) => {
		expect(roundTrip(source)).toBe(markdown)
	})

	it('writes one normal form', () => {
		expect(roundTrip('__bold__ _em_\n\n* item')).toBe('**bold** *em*\n\n- item')
	})

	it('keeps a run of `#` at the end of a heading as text', () => {
		const doc = schema.node('doc', null, [
			schema.node('heading', { level: 1 }, [schema.text('Ticket #')]),
		])

		const markdown = serializeMarkdown(doc)

		expect(markdown).toBe('# Ticket \\#')

		expect(parseMarkdown(markdown).eq(doc)).toBe(true)
	})

	it('writes a rule that no list item reads as a heading or as its marker', () => {
		expect(roundTrip('- a\n  ***')).toBe('- a\n  ___')

		expect(roundTrip('- a\n\n* ---')).toBe('- a\n\n* ___')
	})

	it('escapes text that would read as syntax', () => {
		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [schema.text('# 1. *not* [syntax] _x_ snake_case')]),
			schema.node('paragraph', null, [schema.text('> no quote')]),
			schema.node('paragraph', null, [schema.text('1. no list')]),
		])

		const markdown = serializeMarkdown(doc)

		expect(markdown).toBe(
			'\\# 1. \\*not\\* \\[syntax\\] \\_x\\_ snake_case\n\n\\> no quote\n\n1\\. no list',
		)

		expect(parseMarkdown(markdown).eq(doc)).toBe(true)
	})

	// A line of `=` or `-` after a line of a paragraph makes a setext heading of
	// it, and three of `-`, `*`, or `_` make a rule.
	it.each(['-', '--', '---', '=', '==', '***', '___', '- - -', '-- a', '+'])(
		'keeps the line %j after a line break as text',
		(text) => {
			const doc = schema.node('doc', null, [
				schema.node('paragraph', null, [
					schema.text('a'),
					schema.node('hard_break'),
					schema.text(text),
				]),
			])

			const markdown = serializeMarkdown(doc)

			expect(parseMarkdown(markdown).eq(doc)).toBe(true)

			expect(shape(markdown)).toContain(`<p class="my-3">a<br/>${text}</p>`)
		},
	)

	it('keeps a bang before a link as text, so the link is not an image', () => {
		const link = schema.marks.link.create({ href: 'https://example.com' })

		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [schema.text('Look!'), schema.text('here', [link])]),
		])

		const markdown = serializeMarkdown(doc)

		expect(markdown).toBe('Look\\![here](https://example.com)')

		expect(parseMarkdown(markdown).eq(doc)).toBe(true)
	})

	describe('a bare URL', () => {
		const url = 'https://example.com'

		const link = (href: string) => schema.marks.link.create({ href })

		const paragraph = (...content: Node[]) =>
			schema.node('doc', null, [schema.node('paragraph', null, content)])

		it.each([
			['a letter after it', paragraph(schema.text(url, [link(url)]), schema.text('x'))],
			['a backslash after it', paragraph(schema.text(url, [link(url)]), schema.text('\\'))],
			[
				'a line break after it',
				paragraph(schema.text(url, [link(url)]), schema.node('hard_break'), schema.text('b')),
			],
			[
				'a code span after it',
				paragraph(schema.text(url, [link(url)]), schema.text(' x', [schema.marks.code.create()])),
			],
			['a period at its end', paragraph(schema.text(`${url}.`, [link(`${url}.`)]))],
			['a question mark at its end', paragraph(schema.text(`${url}?`, [link(`${url}?`)]))],
			['a parenthesis at its end', paragraph(schema.text(`${url})`, [link(`${url})`)]))],
			['a web address before it', paragraph(schema.text('www.'), schema.text(url, [link(url)]))],
			['a reference in it', paragraph(schema.text(`${url}/?a&amp;b`, [link(`${url}/?a&amp;b`)]))],
		])('keeps its link with %s', (_, doc) => {
			expect(parseMarkdown(serializeMarkdown(doc)).eq(doc)).toBe(true)
		})

		// The text of an email address reads as a link of its own. That is not
		// this rule, so only the link of the URL counts.
		it('keeps its link with an email address before it', () => {
			const doc = paragraph(schema.text('a@b.c'), schema.text(url, [link(url)]))

			const hrefs: string[] = []

			parseMarkdown(serializeMarkdown(doc)).descendants((node) => {
				if (node.text === url) hrefs.push(...node.marks.map((mark) => mark.attrs.href))
			})

			expect(hrefs).toEqual([url])
		})

		it('stays bare where it reads back as the same link', () => {
			const source = `see ${url}. Or ${url}, ${url}! Or (${url})`

			expect(roundTrip(source)).toBe(source)
		})

		it('takes angle brackets where the text after it would join it', () => {
			expect(serializeMarkdown(paragraph(schema.text(url, [link(url)]), schema.text('x')))).toBe(
				`<${url}>x`,
			)
		})
	})

	it.each([
		['an angle bracket in the destination', 'a>b', null],
		['an opening angle bracket in the destination', 'a<b', null],
		['a backslash in the destination', 'a\\*b', null],
		['a backslash and a space in the destination', 'a b\\', null],
		['a reference in the destination', 'a&amp;b', null],
		['a backslash at the end of the title', 'a', 'b\\'],
		['quotes in the title', 'a', 'say "hi"'],
		['a reference in the title', 'a', 'a &amp; b'],
	])('keeps a link with %s', (_, href, title) => {
		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [
				schema.text('x', [schema.marks.link.create({ href, title })]),
			]),
		])

		expect(parseMarkdown(serializeMarkdown(doc)).eq(doc)).toBe(true)
	})

	it.each([
		['a space before a heading marker', ' # no heading'],
		['three spaces before a quote marker', '   > no quote'],
		['four spaces', '    no code'],
		['a tab', '\tno code'],
	])('writes a paragraph that starts with %s as a paragraph', (_, text) => {
		const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text(text)])])

		expect(parseMarkdown(serializeMarkdown(doc)).firstChild?.type).toBe(schema.nodes.paragraph)

		expect(parseMarkdown(serializeMarkdown(doc)).textContent).toBe(text.trimStart())
	})

	it('drops a mark of whitespace alone at the start of a line', () => {
		const strong = schema.marks.strong.create()

		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [schema.text('  ', [strong]), schema.text('  # a')]),
		])

		expect(serializeMarkdown(doc)).toBe('\\# a')
	})

	it('moves the whitespace at the ends of a mark outside its delimiters', () => {
		const strong = schema.marks.strong.create()

		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [
				schema.text('a'),
				schema.text(' bold ', [strong]),
				schema.text('b'),
			]),
		])

		expect(serializeMarkdown(doc)).toBe('a **bold** b')
	})

	it('keeps two lists of one kind apart', () => {
		const item = (text: string) =>
			schema.node('list_item', null, [schema.node('paragraph', null, [schema.text(text)])])

		const doc = schema.node('doc', null, [
			schema.node('bullet_list', null, [item('a')]),
			schema.node('bullet_list', null, [item('b')]),
		])

		expect(parseMarkdown(serializeMarkdown(doc)).eq(doc)).toBe(true)
	})

	it.each([
		['a blank last line', '```\na\n\n```', 'a\n'],
		['one blank line', '```\n\n```', ''],
		['two blank lines', '```\n\n\n```', '\n'],
		['an indented block', '    a\n\n    b\n', 'a\n\nb'],
	])('holds the lines of a code block with %s', (_, source, code) => {
		expect(parseMarkdown(source).firstChild?.textContent).toBe(code)
	})

	it('drops a line break at the end of a paragraph', () => {
		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [schema.text('a'), schema.node('hard_break')]),
		])

		expect(serializeMarkdown(doc)).toBe('a')
	})

	describe('a line break in a code span', () => {
		const code = schema.marks.code.create()

		const strong = schema.marks.strong.create()

		it.each([
			['code alone', [code], '`foo`\\\n`bar`'],
			['code in bold', [strong, code], '**`foo`\\\n`bar`**'],
		])('ends the span, so the line stays: %s', (_, marks, markdown) => {
			const doc = schema.node('doc', null, [
				schema.node('paragraph', null, [
					schema.text('foo', marks),
					schema.node('hard_break', null, undefined, marks),
					schema.text('bar', marks),
				]),
			])

			expect(serializeMarkdown(doc)).toBe(markdown)

			expect(shape(serializeMarkdown(doc))).toContain('<br/>')
		})

		it('reads back as the code on each line', () => {
			const doc = schema.node('doc', null, [
				schema.node('paragraph', null, [
					schema.text('foo', [code]),
					schema.node('hard_break', null, undefined, [code]),
					schema.text('bar', [code]),
				]),
			])

			const read = parseMarkdown(serializeMarkdown(doc))

			expect(read.firstChild?.childCount).toBe(3)

			expect(read.firstChild?.child(0).marks).toEqual([code])

			expect(read.firstChild?.child(1).type).toBe(schema.nodes.hard_break)

			expect(read.firstChild?.child(2).marks).toEqual([code])
		})

		it.each([
			['the break alone', [], 'foo\\\n\\# bar'],
			['code and the break', [code], '`foo`\\\n\\# bar'],
		])('escapes a block marker after the code mark ends on the break: %s', (_, marks, markdown) => {
			const doc = schema.node('doc', null, [
				schema.node('paragraph', null, [
					schema.text('foo', marks),
					schema.node('hard_break', null, undefined, [code]),
					schema.text('# bar'),
				]),
			])

			expect(serializeMarkdown(doc)).toBe(markdown)

			expect(parseMarkdown(markdown).childCount).toBe(1)
		})
	})

	it('writes a list that two docs share with the marker of its place in each', () => {
		const item = (text: string) =>
			schema.node('list_item', null, [schema.node('paragraph', null, [schema.text(text)])])

		const shared = schema.node('bullet_list', null, [item('b')])

		expect(serializeMarkdown(schema.node('doc', null, [shared]))).toBe('- b')

		const after = schema.node('doc', null, [schema.node('bullet_list', null, [item('a')]), shared])

		expect(serializeMarkdown(after)).toBe('- a\n\n* b')
	})

	it('writes the doc of an edit as it writes a copy of the doc', () => {
		const doc = parseMarkdown(sources.join('\n\n'))

		serializeMarkdown(doc)

		// An edit in the first block. The doc after it keeps each other block.
		const edited = doc.replace(1, 1, doc.slice(1, 3))

		// A copy has new nodes, so it shares no block with the docs above.
		const copy = Node.fromJSON(schema, edited.toJSON())

		expect(serializeMarkdown(edited)).toBe(serializeMarkdown(copy))
	})

	it('drops a line break that only white space follows, so no backslash ends the paragraph', () => {
		const doc = schema.node('doc', null, [
			schema.node('paragraph', null, [
				schema.text('a'),
				schema.node('hard_break'),
				schema.text(' \t'),
				schema.node('hard_break'),
				schema.text(' ', [schema.marks.strong.create()]),
			]),
		])

		expect(serializeMarkdown(doc)).toBe('a')
	})

	// Cases that the round-trip property test found. Each output reads back as
	// the doc and reaches a fixed point.
	describe('output that reads back', () => {
		const { nodes, marks } = schema

		const text = (value: string, ...set: Mark[]) => schema.text(value, set)

		const paragraph = (...content: Node[]) => nodes.paragraph.create(null, content)

		const item = (...content: Node[]) => nodes.list_item.create(null, content)

		const bullets = (...items: Node[]) => nodes.bullet_list.create(null, items)

		const fromZero = (...items: Node[]) => nodes.ordered_list.create({ start: 0 }, items)

		const link = (href: string, title: string | null = null) => marks.link.create({ href, title })

		const em = marks.em.create()

		const strong = marks.strong.create()

		const strike = marks.strike.create()

		const br = (...set: Mark[]) => nodes.hard_break.create(null, null, set)

		it.each<[string, Node[], string]>([
			[
				'a line break at the edge of a span',
				[paragraph(text('a', em), nodes.hard_break.create(null, null, [em]), text('b'))],
				'*a*\\\nb',
			],
			[
				'text that reads as an address',
				[paragraph(text('see https://x.io, www.x.io, and a@x.io'))],
				'see https\\://x.io, www\\.x.io, and a\\@x.io',
			],
			[
				'a link title with a parenthesis and a backtick',
				[paragraph(text('a', link('/a', '(`)')), text('**b**'))],
				'[a](/a "\\(\\`\\)")\\*\\*b\\*\\*',
			],
			['link text that holds a link', [paragraph(text('[]()', link('/c')))], '[\\[\\]\\(\\)](/c)'],
			[
				'a bare URL before a link',
				[paragraph(text('https://x.io', link('https://x.io')), text('[a]', link('/b', 'c')))],
				'<https://x.io>[\\[a\\]](/b "c")',
			],
			[
				'a bare URL after a link of white space alone',
				[
					paragraph(
						text('x'),
						text(' ', link('/a')),
						text('https://x.io', link('https://x.io')),
						text('a '),
						text('https://x.io', link('https://x.io')),
						text(' b'),
					),
				],
				'x <https://x.io>a https://x.io b',
			],
			[
				'a bare URL with white space in its text',
				[paragraph(text('https://x.io ', link('https://x.io')), text('a'))],
				'https://x.io a',
			],
			['a `<`', [paragraph(text('a <b> c'))], 'a \\<b> c'],
			[
				'an address as the text of its link',
				[paragraph(text('www.x.io', link('http://www.x.io')))],
				'[www.x.io](http://www.x.io)',
			],
			[
				'a table row after a line break',
				[paragraph(text('a'), nodes.hard_break.create(), text('-:'))],
				'a\\\n\\-:',
			],
			[
				'code of white space at the end',
				[paragraph(text('a'), nodes.hard_break.create(), text(' \t ', marks.code.create()))],
				'a\\\n`  \t  `',
			],
			[
				'two paragraphs in the item of a tight list',
				[bullets(item(paragraph(text('a')), paragraph(text('b'))))],
				'- a\n\n  b',
			],
			[
				'a list from 0 after a paragraph in a tight list',
				[bullets(item(paragraph(text('a')), fromZero(item(paragraph(text('b'))))))],
				'- a\n\n  0. b',
			],
			[
				'a list with an empty first item after a paragraph in a tight list',
				[
					bullets(
						item(paragraph(text('a')), bullets(item(paragraph()), item(paragraph(text('b'))))),
					),
				],
				'- a\n\n  - \n  - b',
			],
			[
				// `marked` 18 throws on `- a\n  > 0. b\n  c`.
				'a paragraph after a quote in a tight list',
				[
					bullets(
						item(
							paragraph(text('a')),
							nodes.blockquote.create(null, fromZero(item(paragraph(text('b'))))),
							paragraph(text('c')),
						),
					),
				],
				'- a\n\n  > 0. b\n\n  c',
			],
			[
				// `marked` 18 reads `- - a\n    - b\n    - \n  c` with `c` in the item of `a`.
				'a paragraph after a list that ends with an empty item in a tight list',
				[
					bullets(
						item(
							paragraph(),
							bullets(
								item(paragraph(text('a')), bullets(item(paragraph(text('b'))), item(paragraph()))),
							),
							paragraph(text('c')),
						),
					),
				],
				'- - a\n    - b\n    - \n\n  c',
			],
			[
				'a paragraph after a list that ends with an empty item in the item of a tight list',
				[
					bullets(
						item(
							paragraph(text('a')),
							bullets(item(paragraph(text('b'))), item(paragraph())),
							paragraph(text('c')),
						),
					),
				],
				'- a\n  - b\n  - \n  c',
			],
			[
				'code in emphasis before a letter',
				[paragraph(text('a', em, marks.code.create()), text('b'))],
				'*`a`*&#98;',
			],
			[
				'strong text that ends with punctuation before a letter',
				[paragraph(text('a.', strong), text('b'))],
				'**a.**&#98;',
			],
			[
				'strong text that starts with punctuation after a letter',
				[paragraph(text('a'), text('.b', strong))],
				'&#97;**.b**',
			],
			[
				'a bare URL before strong text that starts with punctuation',
				[paragraph(text('https://x.io', link('https://x.io')), text('.b', strong))],
				'<https://x.io>**.b**',
			],
			[
				'a bare URL before emphasis in strong text',
				[
					paragraph(
						text('https://x.io', link('https://x.io')),
						text(' '),
						text('a', strong),
						text('.b', strong, em),
					),
				],
				'https://x.io **&#97;*.b***',
			],
			['strong text before emphasis', [paragraph(text('a', strong), text('b', em))], '**a**_b_'],
			[
				'strong text that ends with punctuation before struck text',
				[paragraph(text('a.', strong), text('b', strike))],
				'__a.__~~b~~',
			],
			[
				'emphasis at the start of strong text that holds more',
				[paragraph(text('a', strong, em), text(' b', strong))],
				'**_a_ b**',
			],
			[
				'a line break at the start of a span',
				[paragraph(text('a'), text(' ', strike), br(strike), text('|b', strike))],
				'a \\\n~~|b~~',
			],
			[
				'a block tag at the start of a paragraph',
				[
					paragraph(
						nodes.raw_inline.create({ source: '<div>' }),
						text(' for a '),
						text('box', strong),
					),
				],
				'&#32;<div> for a **box**',
			],
			[
				'a block tag after a line break',
				[paragraph(text('Use'), br(), nodes.raw_inline.create({ source: '<div>' }), text(' it'))],
				'Use\\\n&#32;<div> it',
			],
			[
				'an inline tag at the start of a paragraph',
				[paragraph(nodes.raw_inline.create({ source: '<kbd>' }), text('K'))],
				'<kbd>K',
			],
			[
				'a list before a task list',
				[bullets(item(paragraph(text('a')))), nodes.raw.create({ source: '- [ ] task' })],
				'* a\n\n- [ ] task',
			],
		])('writes %s', (_, content, markdown) => {
			const doc = schema.node('doc', null, content)

			expect(serializeMarkdown(doc)).toBe(markdown)

			expect(roundTrip(markdown)).toBe(markdown)
		})
	})
})

describe('the plain text of a copy', () => {
	it.each([
		['an image', 'see ![a](/x.png) now', '![a](/x.png)'],
		['a linked image', 'see [![a](/x.png)](/u) now', '[![a](/x.png)](/u)'],
		['a table', '| a |\n| --- |\n| b |', '| a |\n| --- |\n| b |'],
	])('is the Markdown of %s that the reader selects alone', (_, source, markdown) => {
		const doc = parseMarkdown(source)

		let at = -1

		doc.descendants((node, pos) => {
			if (node.type === schema.nodes.raw || node.type === schema.nodes.raw_inline) at = pos
		})

		expect(clipboardText(NodeSelection.create(doc, at).content())).toBe(markdown)
	})

	/** The plain text of a copy of `source` from the start of `from` to the end of `to`. */
	function copy(source: string, from: string, to = from): string {
		const doc = parseMarkdown(source)

		let start = -1

		let end = -1

		doc.descendants((node, pos) => {
			if (!node.isText) return

			const text = node.text ?? ''

			if (start < 0 && text.includes(from)) start = pos + text.indexOf(from)

			if (text.includes(to)) end = pos + text.indexOf(to) + to.length
		})

		return clipboardText(TextSelection.create(doc, start, end).content())
	}

	const code = '```js\nconst a = 5*3\nconst b = 1\n```'

	it.each([
		[
			'a block tag after a line break',
			'Use\\\n&#32;<div> it',
			'Use',
			' it',
			'Use\\\n&#32;<div> it',
		],
		['a line of a code block', code, 'const a', '5*3', 'const a = 5*3'],
		['all the code of a code block', code, 'const a', 'b = 1', 'const a = 5*3\nconst b = 1'],
		[
			'code in a list item',
			`- item\n\n  ${code.replaceAll('\n', '\n  ')}`,
			'const a',
			'5*3',
			'const a = 5*3',
		],
	])('is the code for %s', (_, source, from, to, text) => {
		expect(copy(source, from, to)).toBe(text)
	})

	it.each([
		['text with a format', '**bold** 5*3', 'bold', '3', '**bold** 5\\*3'],
		['a word of a heading', '## Search', 'Search', 'Search', 'Search'],
		['a word of a list item', '- Share a *saved* query', 'saved', 'saved', '*saved*'],
		['a word of a quote', '> a quote', 'quote', 'quote', 'quote'],
		['text of a heading that reads as a marker', '# 1. Step', '1.', 'Step', '1\\. Step'],
		[
			'a code block and the text after it',
			`${code}\n\nafter`,
			'b = 1',
			'after',
			'```js\nb = 1\n```\n\nafter',
		],
	])('is the Markdown of %s', (_, source, from, to, markdown) => {
		expect(copy(source, from, to)).toBe(markdown)
	})
})
