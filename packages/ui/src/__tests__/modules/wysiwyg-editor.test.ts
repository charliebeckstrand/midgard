// @vitest-environment jsdom

import { AllSelection, TextSelection } from 'prosemirror-state'
import { describe, expect, it, onTestFinished } from 'vitest'
import { serializeMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/serialize'
import type { WysiwygEditor } from '../../modules/wysiwyg/wysiwyg-editor'
import { createWysiwygEditor } from '../../modules/wysiwyg/wysiwyg-editor'

/** An editor of `source` with the caret after the text `before`, which one text node holds. */
function editAfter(source: string, before: string): WysiwygEditor {
	const editor = createWysiwygEditor(document.createElement('div'), source, [], {
		attributes: {},
		editable: true,
		onChange: () => {},
		onUpdate: () => {},
		onEnter: undefined,
		onKeyDown: undefined,
		onLink: () => false,
	})

	onTestFinished(() => editor.destroy())

	const { state, dispatch } = editor.view

	state.doc.descendants((node, pos) => {
		const at = node.text?.indexOf(before) ?? -1

		if (at < 0) return

		dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos + at + before.length)))
	})

	return editor
}

/** The Markdown of an editor after `act`, with `^` at the caret. */
function editMarkdown(editor: WysiwygEditor, act: () => void): string {
	act()

	const { tr } = editor.view.state

	return serializeMarkdown(tr.insertText('^').doc)
}

/** The Markdown of an editor after Shift+Enter, as {@link editMarkdown} gives it. */
function shiftEnter(editor: WysiwygEditor): string {
	return editMarkdown(editor, () =>
		editor.replay({
			type: 'key',
			key: 'Enter',
			code: 'Enter',
			keyCode: 13,
			shiftKey: true,
			altKey: false,
			ctrlKey: false,
			metaKey: false,
		}),
	)
}

describe('Shift+Enter in a field with no onEnter', () => {
	it.each([
		['breaks the line of a paragraph', 'abcd', 'ab', 'ab\\\n^cd'],
		// A heading holds no line break, so the key does what Enter does.
		['splits a heading', '# abcd', 'ab', '# ab\n\n# ^cd'],
		['starts a paragraph after a heading', '# abcd', 'abcd', '# abcd\n\n^'],
		['adds a line in a code block', '```\nabcd\n```', 'ab', '```\nab\n^cd\n```'],
	])('%s', (_, source, before, markdown) => {
		expect(shiftEnter(editAfter(source, before))).toBe(markdown)
	})

	it.each([
		['# x', '# x [www.a.dev](http://www.a.dev)\n\n^'],
		['x', 'x [www.a.dev](http://www.a.dev)\\\n^'],
	])('links a web address before the caret first in %j', (source, markdown) => {
		const editor = editAfter(source, 'x')

		editor.replay({ type: 'text', text: ' www.a.dev' })

		expect(shiftEnter(editor)).toBe(markdown)
	})

	it('replaces a selection of the whole doc with the line break', () => {
		const editor = editAfter('# abcd', 'ab')

		editor.view.dispatch(editor.view.state.tr.setSelection(new AllSelection(editor.view.state.doc)))

		expect(shiftEnter(editor)).toBe('\\\n^')
	})
})

describe('a delete that the field held before the load', () => {
	it.each([
		['line', false, '```\none\ntwo\nsix\n```', 'two', '```\none\n^\nsix\n```'],
		['line', true, '```\none\ntwo\nsix\n```', 'one\n', '```\none\n^\nsix\n```'],
		['line', false, 'one\\\ntwo', 'two', 'one\\\n^'],
		// An atom does not end the line.
		['line', false, 'a ![a](b.png) b', ' b', '^'],
		// At the edge of the line, the line break goes.
		['line', false, '```\none\ntwo\n```', 'one\n', '```\none^two\n```'],
		['line', true, '```\none\ntwo\n```', 'one', '```\none^two\n```'],
		['word', false, 'foo ![a](b.png)bar', 'bar', 'foo ![a](b.png)^'],
		['word', true, 'foo![a](b.png) bar', 'f', 'f^![a](b.png) bar'],
		['word', false, 'one two', 'two', 'one ^'],
		['word', true, 'one two', 'one', 'one^'],
	] as const)('of a %s (forward: %s) in %j after %j', (unit, forward, source, before, markdown) => {
		const editor = editAfter(source, before)

		expect(editMarkdown(editor, () => editor.replay({ type: 'delete', forward, unit }))).toBe(
			markdown,
		)
	})

	it.each([false, true])('of a word that is an atom (forward: %s)', (forward) => {
		const editor = editAfter('foo ![a](b.png)bar', forward ? 'foo ' : 'bar')

		// The first delete removes the word next to the atom.
		if (!forward) editor.replay({ type: 'delete', forward, unit: 'word' })

		expect(
			editMarkdown(editor, () => editor.replay({ type: 'delete', forward, unit: 'word' })),
		).toBe(forward ? 'foo ^bar' : 'foo ^')
	})
})
