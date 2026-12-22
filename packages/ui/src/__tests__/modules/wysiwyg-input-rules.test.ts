// @vitest-environment jsdom

import { splitBlock } from 'prosemirror-commands'
import { history, undo } from 'prosemirror-history'
import { undoInputRule } from 'prosemirror-inputrules'
import type { Node as ProseMirrorNode } from 'prosemirror-model'
import { EditorState, TextSelection } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import { describe, expect, it, onTestFinished } from 'vitest'
import {
	fenceOnEnter,
	linkThen,
	wysiwygInputRules,
} from '../../modules/wysiwyg/engine/wysiwyg-input-rules'
import { parseMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/parse'
import { serializeMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/serialize'
import { schema } from '../../modules/wysiwyg/engine/wysiwyg-schema'

/**
 * Types each character of `keys` at the start of `source`, as the view gives a
 * typed character to the input rules, and gives the doc. With `code`,
 * the text goes in with the code mark on, as after a press on the Code action.
 */
function typeDoc(keys: string, code = false, source = ''): ProseMirrorNode {
	let state = EditorState.create({ doc: parseMarkdown(source), plugins: [wysiwygInputRules()] })

	state = state.apply(state.tr.setSelection(TextSelection.atStart(state.doc)))

	if (code) state = state.apply(state.tr.addStoredMark(schema.marks.code.create()))

	const view = new EditorView(document.createElement('div'), { state })

	for (const char of keys) {
		const { from, to } = view.state.selection

		const insert = () => view.state.tr.insertText(char, from, to)

		if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, char, insert))) {
			view.dispatch(insert())
		}
	}

	const { doc } = view.state

	view.destroy()

	return doc
}

/** The Markdown of {@link typeDoc}. */
const typeIn = (keys: string, code = false) => serializeMarkdown(typeDoc(keys, code))

describe('the Markdown shortcuts of a Wysiwyg', () => {
	it.each([
		['a **b** c', 'a **b** c'],
		['a __b__ c', 'a **b** c'],
		['a *b* c', 'a *b* c'],
		['a _b_ c', 'a *b* c'],
		['a ~~b~~ c', 'a ~~b~~ c'],
		['a `b` c', 'a `b` c'],
		['foo__bar__', 'foo\\_\\_bar\\_\\_'],
		['**a *b***', '**a *b***'],
		['`2*3*4`', '`2*3*4`'],
		['**a `c` b**', '**a `c` b**'],
	])('turns %j into %j', (keys, markdown) => {
		expect(typeIn(keys)).toBe(markdown)
	})

	it.each([
		['a `xy`**b**', 'a `xy`**b**'],
		['`x`**b**', '`x`**b**'],
		['a `xy`*b*', 'a `xy`*b*'],
		['a `xy`~~b~~', 'a `xy`~~b~~'],
	])('makes emphasis right after a code span: %j', (keys, markdown) => {
		expect(typeIn(keys)).toBe(markdown)
	})

	it('makes no emphasis in text that has the code mark', () => {
		expect(typeIn('a **b**', true)).toBe('`a **b**`')
	})

	// A code block holds no atom, and a heading holds no line break.
	it.each([
		['``` ', '![a](b.png) x\\\ny', '```\n![a](b.png) x\ny\n```'],
		['## ', '![a](b.png) x\\\ny', '## ![a](b.png) x y'],
		// The first block of a list item must be a paragraph.
		['# ', '- a', '- \\# a'],
	])('keeps the text of the block after a typed %j before %j', (keys, source, markdown) => {
		expect(serializeMarkdown(typeDoc(keys, false, source))).toBe(markdown)
	})

	// A message reads a marker of more than nine digits as text.
	it.each([
		['1. a', 'ordered_list'],
		['123456789. a', 'ordered_list'],
		['1234567890. a', 'paragraph'],
	])('reads %j as a block of type %s', (keys, type) => {
		expect(typeDoc(keys).firstChild?.type.name).toBe(type)
	})
})

const { nodes } = schema

/**
 * Puts the caret in `doc` after the text `before` of the first block that
 * holds it, runs Enter on the fence, and gives if the command ran and the
 * JSON of the doc after it.
 */
function enterAfter(doc: ProseMirrorNode, before: string): [boolean, string] {
	let caret = -1

	doc.descendants((node, pos) => {
		if (caret < 0 && node.isTextblock && node.textContent.startsWith(before)) {
			caret = pos + 1 + before.length
		}
	})

	let state = EditorState.create({ doc })

	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, caret)))

	const ran = fenceOnEnter(state, (tr) => {
		state = state.apply(tr)
	})

	return [ran, json(state.doc)]
}

const json = (doc: ProseMirrorNode) => JSON.stringify(doc.toJSON())

const paragraph = (text: string) => nodes.paragraph.create(null, text ? schema.text(text) : null)

describe('the fence rule on Enter', () => {
	it.each([
		['```js', 'js'],
		['```', ''],
		['```C++', 'C++'],
	])('makes a code block from %j', (text, lang) => {
		expect(enterAfter(nodes.doc.create(null, paragraph(text)), text)).toEqual([
			true,
			json(nodes.doc.create(null, nodes.code_block.create({ lang }))),
		])
	})

	it('keeps the text after the caret as the code', () => {
		expect(enterAfter(nodes.doc.create(null, paragraph('```jsconst a')), '```js')).toEqual([
			true,
			json(parseMarkdown('```js\nconst a\n```')),
		])
	})

	it.each(['``js', 'a ```js', '```js x', '````'])('does nothing after %j', (text) => {
		const doc = nodes.doc.create(null, paragraph(text))

		expect(enterAfter(doc, text)).toEqual([false, json(doc)])
	})

	it('does nothing in a code block', () => {
		const doc = nodes.doc.create(null, nodes.code_block.create(null, schema.text('```js')))

		expect(enterAfter(doc, '```js')[0]).toBe(false)
	})

	it('does nothing where a code block cannot go, as in the first block of a list item', () => {
		const doc = nodes.doc.create(
			null,
			nodes.bullet_list.create(null, nodes.list_item.create(null, paragraph('```js'))),
		)

		expect(enterAfter(doc, '```js')[0]).toBe(false)
	})
})

describe('a typed web address', () => {
	/** A view of `source` with the caret at its end, after a type of each character of `keys`. */
	function typed(source: string, keys = ''): EditorView {
		let state = EditorState.create({
			doc: parseMarkdown(source),
			plugins: [wysiwygInputRules(), history()],
		})

		state = state.apply(state.tr.setSelection(TextSelection.atEnd(state.doc)))

		const view = new EditorView(document.createElement('div'), { state })

		onTestFinished(() => view.destroy())

		for (const char of keys) {
			const { from, to } = view.state.selection

			const insert = () => view.state.tr.insertText(char, from, to)

			if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, char, insert))) {
				view.dispatch(insert())
			}
		}

		return view
	}

	/** The text and the URL of each link of a doc. */
	function links(doc: ProseMirrorNode): [string, string][] {
		const found: [string, string][] = []

		doc.descendants((node) => {
			const link = schema.marks.link.isInSet(node.marks)

			if (link) found.push([node.text ?? '', link.attrs.href])
		})

		return found
	}

	it.each([
		['see https://example.com/a ', [['https://example.com/a', 'https://example.com/a']]],
		['(https://example.com). ', [['https://example.com', 'https://example.com']]],
		['www.example.com ', [['www.example.com', 'http://www.example.com']]],
		['ada@example.com ', [['ada@example.com', 'mailto:ada@example.com']]],
		['example.com ', []],
		['https://example.com', []],
	])('links %j as a message links it', (keys, expected) => {
		expect(links(typed('', keys).state.doc)).toEqual(expected)
	})

	it('keeps the typed space out of the link', () => {
		const view = typed('', 'https://example.com a')

		expect(view.state.doc.textContent).toBe('https://example.com a')

		expect(links(view.state.doc)).toEqual([['https://example.com', 'https://example.com']])
	})

	it.each([
		['in a code span', '`https://example.com`'],
		['in a code block', '```\nhttps://example.com\n```'],
		['in a link', '[https://example.com/a](https://example.com/b)'],
	])('makes no link %s', (_, source) => {
		const before = parseMarkdown(source)

		expect(links(typed(source, ' ').state.doc)).toEqual(links(before))
	})

	it('takes the link back on a Backspace right after the space', () => {
		const view = typed('', 'https://example.com ')

		undoInputRule(view.state, view.dispatch)

		expect(links(view.state.doc)).toEqual([])

		expect(view.state.doc.textContent).toBe('https://example.com ')
	})

	it('links the address before the caret on Enter, then runs the key', () => {
		const view = typed('', 'https://example.com')

		expect(linkThen(splitBlock)(view.state, view.dispatch, view)).toBe(true)

		expect(view.state.doc.childCount).toBe(2)

		expect(links(view.state.doc)).toEqual([['https://example.com', 'https://example.com']])
	})
	it('takes back the link and the key in one undo, as for a space', () => {
		const view = typed('', 'https://example.com')

		linkThen(splitBlock)(view.state, view.dispatch, view)

		undo(view.state, view.dispatch)

		expect(view.state.doc.childCount).toBe(1)

		expect(links(view.state.doc)).toEqual([])

		expect(view.state.doc.textContent).toBe('https://example.com')
	})
})
