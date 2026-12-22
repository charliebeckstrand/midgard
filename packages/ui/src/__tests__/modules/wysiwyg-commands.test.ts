// @vitest-environment node

import type { Transaction } from 'prosemirror-state'
import { AllSelection, EditorState, TextSelection } from 'prosemirror-state'
import { describe, expect, it } from 'vitest'
import {
	exitCodeOnEmptyLine,
	headingLevel,
	headingToParagraph,
	linkDraft,
	moveListItems,
	pasteLink,
	setHeadingLevel,
	setLink,
	wysiwygCommands,
} from '../../modules/wysiwyg/engine/wysiwyg-commands'
import { parseMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/parse'
import { serializeMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/serialize'
import { schema } from '../../modules/wysiwyg/engine/wysiwyg-schema'

/** Runs the Code block action with the caret in the first block, and gives the Markdown. */
function toggleCodeBlock(source: string): string {
	let state = EditorState.create({ doc: parseMarkdown(source) })

	state = state.apply(state.tr.setSelection(EditorState.create({ doc: state.doc }).selection))

	const ran = wysiwygCommands.codeBlock.run(state, (tr: Transaction) => {
		state = state.apply(tr)
	})

	expect(ran).toBe(true)

	return serializeMarkdown(state.doc)
}

describe('the Code block action', () => {
	it('keeps the line breaks of a paragraph as lines of the code', () => {
		expect(toggleCodeBlock('one\\\ntwo')).toBe('```\none\ntwo\n```')
	})

	it('keeps the lines of the code as line breaks of a paragraph', () => {
		expect(toggleCodeBlock('```\none\ntwo\n```')).toBe('one\\\ntwo')
	})

	it('keeps an inline atom as its source in the code', () => {
		expect(toggleCodeBlock('See ![chart](chart.png) here')).toBe(
			'```\nSee ![chart](chart.png) here\n```',
		)
	})

	it('keeps each atom of a selection of more than one block', () => {
		expect(runBlock(selectAll('![a](a.png) b\n\n![c](c.png) d'), 'codeBlock').markdown).toBe(
			'```\n![a](a.png) b\n```\n\n```\n![c](c.png) d\n```',
		)
	})

	it('changes only the blocks that can be code, and keeps each inline node of the others', () => {
		// The first block of a list item must be a paragraph.
		const { ran, markdown } = runBlock(
			selectAll('- ![a](a.png)\n\n![b](b.png) c\\\nd'),
			'codeBlock',
		)

		expect(ran).toBe(true)

		expect(markdown).toBe('- ![a](a.png)\n\n```\n![b](b.png) c\nd\n```')
	})
})

describe('a mark action on a range', () => {
	it('adds the mark to a range that has it in part, as its off state says, and then removes it', () => {
		// A partly bold paragraph, and a code block whose text cannot be bold.
		let state = EditorState.create({ doc: parseMarkdown('a **b** c\n\n```\ncode\n```') })

		state = state.apply(
			state.tr.setSelection(TextSelection.create(state.doc, 1, state.doc.content.size - 1)),
		)

		const bold = wysiwygCommands.bold

		const press = () =>
			bold.run(state, (tr: Transaction) => {
				state = state.apply(tr)
			})

		expect(bold.active(state)).toBe(false)

		press()

		expect(serializeMarkdown(state.doc)).toBe('**a b c**\n\n```\ncode\n```')

		expect(bold.active(state)).toBe(true)

		press()

		expect(serializeMarkdown(state.doc)).toBe('a b c\n\n```\ncode\n```')
	})
})

/** Runs a block action on a state, and gives the Markdown and whether the action is then on. */
function runBlock(state: EditorState, action: 'bulletList' | 'quote' | 'codeBlock') {
	let next = state

	const ran = wysiwygCommands[action].run(state, (tr: Transaction) => {
		next = next.apply(tr)
	})

	return {
		ran,
		markdown: serializeMarkdown(next.doc),
		active: wysiwygCommands[action].active(next),
	}
}

/** A state of a source with all of the doc selected, as Mod+A selects it. */
function selectAll(source: string): EditorState {
	const state = EditorState.create({ doc: parseMarkdown(source) })

	return state.apply(state.tr.setSelection(new AllSelection(state.doc)))
}

describe('a block action', () => {
	it('reads a selection of the whole doc as its text, so a list or a quote turns off', () => {
		expect(wysiwygCommands.bulletList.active(selectAll('- a\n- b'))).toBe(true)

		expect(runBlock(selectAll('- a\n- b'), 'bulletList')).toEqual({
			ran: true,
			markdown: 'a\n\nb',
			active: false,
		})

		expect(runBlock(selectAll('> a\n>\n> b'), 'quote')).toEqual({
			ran: true,
			markdown: 'a\n\nb',
			active: false,
		})
	})

	it('quotes the whole list from a list item, and takes the list out of the quote again', () => {
		// The caret in the text of the first item.
		const quoted = runBlock(selectText('- a\n- b', 2), 'quote')

		expect(quoted).toEqual({ ran: true, markdown: '> - a\n> - b', active: true })

		const state = EditorState.create({ doc: parseMarkdown(quoted.markdown) })

		const caret = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 4)))

		expect(runBlock(caret, 'quote')).toEqual({ ran: true, markdown: '- a\n- b', active: false })
	})
})

/**
 * A state of a source with the selection from `from` to `to`, as offsets in
 * the text of its one paragraph.
 */
function selectText(source: string, from: number, to = from): EditorState {
	const state = EditorState.create({ doc: parseMarkdown(source) })

	return state.apply(state.tr.setSelection(TextSelection.create(state.doc, from + 1, to + 1)))
}

/** Runs the link of the dialog on a state, and gives the next state. */
function applyLink(state: EditorState, href: string, text: string): EditorState {
	let next = state

	setLink(href, text)(state, (tr: Transaction) => {
		next = next.apply(tr)
	})

	return next
}

/** Runs the link of the dialog on a state, and gives the Markdown and the selected text. */
function link(state: EditorState, href: string, text: string) {
	const next = applyLink(state, href, text)

	const { from, to } = next.selection

	return { markdown: serializeMarkdown(next.doc), selected: next.doc.textBetween(from, to) }
}

describe('the link of the dialog', () => {
	it('gives the selected text, and the text and the URL of a link at the caret', () => {
		expect(linkDraft(selectText('Read the docs', 5, 8))).toEqual({ text: 'the', href: '' })

		expect(linkDraft(selectText('Read [the docs](https://a.dev) now', 7))).toEqual({
			text: 'the docs',
			href: 'https://a.dev',
		})

		expect(linkDraft(selectText('Read', 4))).toEqual({ text: '', href: '' })
	})

	it('links the selected text, keeps its marks, and keeps it selected', () => {
		expect(link(selectText('Read **the** docs', 5, 8), 'https://a.dev', 'the')).toEqual({
			markdown: 'Read [**the**](https://a.dev) docs',
			selected: 'the',
		})
	})

	it('replaces the selected text with new text, and selects it', () => {
		expect(link(selectText('Read the docs', 5, 13), 'https://a.dev', 'the guide')).toEqual({
			markdown: 'Read [the guide](https://a.dev)',
			selected: 'the guide',
		})
	})

	it('puts the text and the link in at the caret, and the caret after it', () => {
		const state = selectText('Read  now', 5)

		expect(link(state, 'https://a.dev', 'the docs')).toEqual({
			markdown: 'Read [the docs](https://a.dev) now',
			selected: '',
		})

		// A link whose text is its URL is an autolink.
		expect(link(state, 'https://a.dev', '').markdown).toBe('Read https://a.dev now')
	})

	it('takes the URL as the text when the text is empty', () => {
		expect(
			link(selectText('Read [the docs](https://a.dev) now', 7), 'https://b.dev', '').markdown,
		).toBe('Read https://b.dev now')

		expect(link(selectText('Read the docs', 5, 13), 'https://a.dev', '').markdown).toBe(
			'Read https://a.dev',
		)

		// With no URL too, the text stays.
		expect(link(selectText('Read [the docs](https://a.dev) now', 7), '', '').markdown).toBe(
			'Read the docs now',
		)
	})

	it('gives a range of more than one line as one line, and keeps its lines when it does not change', () => {
		const source = 'a\\\nb\n\n```\none\ntwo\n```'

		const { text } = linkDraft(selectAll(source))

		expect(text).toBe('a b one two')

		expect(link(selectAll(source), 'https://a.dev', text).markdown).toBe(
			'[a\\\nb](https://a.dev)\n\n```\none\ntwo\n```',
		)
	})

	it('changes the text and the URL of the link at the caret', () => {
		expect(
			link(selectText('Read [the docs](https://a.dev) now', 7), 'https://b.dev', 'it'),
		).toEqual({ markdown: 'Read [it](https://b.dev) now', selected: '' })
	})

	it('removes the link with an empty URL, and the text stays', () => {
		expect(link(selectText('Read [the docs](https://a.dev) now', 7), '', 'the docs').markdown).toBe(
			'Read the docs now',
		)
	})

	it('reads a selection of the whole doc as its text', () => {
		expect(linkDraft(selectAll('[Read](https://a.dev) the docs'))).toEqual({
			text: 'Read the docs',
			href: 'https://a.dev',
		})

		for (const source of ['hello', 'a\n\nb']) {
			const next = applyLink(selectAll(source), 'https://a.dev', 'hi')

			const { from, to, $from, $to } = next.selection

			expect(serializeMarkdown(next.doc)).toBe('[hi](https://a.dev)')

			expect(next.doc.textBetween(from, to)).toBe('hi')

			// A text selection has its ends in text, not in the doc.
			expect($from.parent.inlineContent && $to.parent.inlineContent).toBe(true)
		}

		expect(link(selectAll('a\n\nb'), 'https://a.dev', 'a b').markdown).toBe(
			'[a](https://a.dev)\n\n[b](https://a.dev)',
		)
	})

	it('puts no link in a code block', () => {
		expect(link(selectText('```\ncode\n```', 2), 'https://a.dev', 'x').markdown).toBe(
			'```\ncoxde\n```',
		)
	})
})

/** Runs a paste of `text` on a state, and gives the Markdown and the selected text, or `null` when the paste does not link. */
function paste(state: EditorState, text: string) {
	let next = state

	const ran = pasteLink(text)(state, (tr: Transaction) => {
		next = next.apply(tr)
	})

	if (!ran) return null

	const { from, to } = next.selection

	return { markdown: serializeMarkdown(next.doc), selected: next.doc.textBetween(from, to) }
}

describe('a URL pasted over a selection', () => {
	it('links the selected text, keeps its marks, and keeps it selected', () => {
		expect(paste(selectText('Read **the** docs', 5, 8), 'https://a.dev')).toEqual({
			markdown: 'Read [**the**](https://a.dev) docs',
			selected: 'the',
		})
	})

	it('takes the URL as the clipboard has it, without the white space around it', () => {
		expect(paste(selectText('Read the docs', 9, 13), ' https://a.dev/*x*_y_\n')?.markdown).toBe(
			'Read the [docs](https://a.dev/*x*_y_)',
		)
	})

	it('changes the URL of a selected link', () => {
		expect(
			paste(selectText('Read [the docs](https://a.dev) now', 5, 13), 'https://b.dev')?.markdown,
		).toBe('Read [the docs](https://b.dev) now')
	})

	it('links the text of each block of a selection of the whole doc', () => {
		expect(paste(selectAll('a\n\nb'), 'https://a.dev')?.markdown).toBe(
			'[a](https://a.dev)\n\n[b](https://a.dev)',
		)
	})

	it('leaves the paste to the editor at a caret, in a code block, and for text that is not one web URL', () => {
		expect(paste(selectText('Read', 4), 'https://a.dev')).toBeNull()

		expect(paste(selectText('```\ncode\n```', 0, 4), 'https://a.dev')).toBeNull()

		for (const text of [
			'see https://a.dev',
			'https://a.dev https://b.dev',
			'a.dev',
			'javascript:alert(1)',
			'',
		]) {
			expect(paste(selectText('Read the docs', 5, 8), text)).toBeNull()
		}
	})
})

/**
 * Runs the new-line exit with the caret at the end of a code block of `code`,
 * and a paragraph of `next` after it when given. It gives the Markdown and the
 * type of the block of the caret, or `null` when the command does not apply.
 */
function newLineAtCodeEnd(
	code: string,
	next?: string,
): { markdown: string; caretIn: string } | null {
	const blocks = [schema.node('code_block', null, code ? schema.text(code) : undefined)]

	if (next) blocks.push(schema.node('paragraph', null, schema.text(next)))

	let state = EditorState.create({ doc: schema.node('doc', null, blocks) })

	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1 + code.length)))

	const ran = exitCodeOnEmptyLine(state, (tr: Transaction) => {
		state = state.apply(tr)
	})

	if (!ran) return null

	return { markdown: serializeMarkdown(state.doc), caretIn: state.selection.$head.parent.type.name }
}

describe('a new line at the end of a code block', () => {
	it('stays in the code after a line with text', () => {
		expect(newLineAtCodeEnd('one')).toBeNull()
	})

	it('leaves the code on an empty last line, and removes that line', () => {
		expect(newLineAtCodeEnd('one\n')).toEqual({ markdown: '```\none\n```', caretIn: 'paragraph' })
	})

	it('puts the paragraph right after the block, before the next block', () => {
		expect(newLineAtCodeEnd('one\n', 'Next')).toEqual({
			markdown: '```\none\n```\n\nNext',
			caretIn: 'paragraph',
		})
	})

	it('makes an empty code block a paragraph', () => {
		expect(newLineAtCodeEnd('')).toEqual({ markdown: '', caretIn: 'paragraph' })
	})
})

describe('the heading levels', () => {
	/** A state of `source` with the selection from `from` to `to`, or all of the doc. */
	function buildState(source: string, from?: number, to = from): EditorState {
		const state = EditorState.create({ doc: parseMarkdown(source) })

		const selection =
			from === undefined
				? new AllSelection(state.doc)
				: TextSelection.create(state.doc, from, to ?? from)

		return state.apply(state.tr.setSelection(selection))
	}

	/** Runs a command, and gives whether it ran and the Markdown after it. */
	function run(state: EditorState, command: typeof headingToParagraph) {
		let next = state

		const ran = command(state, (tr: Transaction) => {
			next = state.apply(tr)
		})

		return { ran, markdown: serializeMarkdown(next.doc) }
	}

	it('reads the level of the blocks of the selection, or none for mixed or deep levels', () => {
		expect(headingLevel(buildState('Text', 1))).toBe(0)

		expect(headingLevel(buildState('## Title', 1))).toBe(2)

		// A level below 3 has no button in the toolbar.
		expect(headingLevel(buildState('#### Deep', 1))).toBeNull()

		expect(headingLevel(buildState('```\ncode\n```', 1))).toBeNull()

		// The blocks of a whole selection have different levels.
		expect(headingLevel(buildState('## Title\n\nText'))).toBeNull()

		expect(headingLevel(buildState('## One\n\n## Two'))).toBe(2)
	})

	it('turns a heading action on only while each block of the selection has its level', () => {
		expect(wysiwygCommands.heading2.active(buildState('## Title', 1))).toBe(true)

		expect(wysiwygCommands.heading1.active(buildState('## Title', 1))).toBe(false)

		expect(wysiwygCommands.heading2.active(buildState('## Title\n\nText'))).toBe(false)

		expect(wysiwygCommands.heading2.active(buildState('## One\n\n## Two'))).toBe(true)
	})

	it('toggles a heading action: on gives its level, and on again gives text', () => {
		expect(run(buildState('Title', 1), wysiwygCommands.heading2.run).markdown).toBe('## Title')

		expect(run(buildState('## Title', 1), wysiwygCommands.heading2.run).markdown).toBe('Title')

		// Another level replaces the level, as no level is off first.
		expect(run(buildState('## Title', 1), wysiwygCommands.heading1.run).markdown).toBe('# Title')

		// Mixed levels are not on, so each block takes the level.
		expect(run(buildState('## One\n\nTwo'), wysiwygCommands.heading2.run).markdown).toBe(
			'## One\n\n## Two',
		)

		// The first block of a list item must be a paragraph.
		expect(run(buildState('- item', 3), wysiwygCommands.heading1.run).ran).toBe(false)
	})

	it('makes a line break of the text a space, with the marks of the line break', () => {
		let state = buildState('foo\\\nbar ![a](a.png)', 1, 8)

		wysiwygCommands.bold.run(state, (tr: Transaction) => {
			state = state.apply(tr)
		})

		expect(run(state, wysiwygCommands.heading1.run).markdown).toBe('# **foo bar** ![a](a.png)')
	})

	it('sets the level of each block of the selection, and text again', () => {
		expect(run(buildState('One\n\nTwo'), setHeadingLevel(2)).markdown).toBe('## One\n\n## Two')

		expect(run(buildState('### Title', 1), setHeadingLevel(1)).markdown).toBe('# Title')

		expect(run(buildState('### Title', 1), setHeadingLevel(0)).markdown).toBe('Title')
	})

	it('cannot make a heading of the first block of a list item, or set the level a block has', () => {
		// The first block of an item must be a paragraph.
		expect(run(buildState('- item', 3), setHeadingLevel(1)).ran).toBe(false)

		expect(run(buildState('## Title', 1), setHeadingLevel(2)).ran).toBe(false)
	})

	it('makes a heading text on Backspace at its start, and only there', () => {
		expect(run(buildState('## Title', 1), headingToParagraph)).toEqual({
			ran: true,
			markdown: 'Title',
		})

		expect(run(buildState('## Title', 3), headingToParagraph).ran).toBe(false)

		expect(run(buildState('Text', 1), headingToParagraph).ran).toBe(false)

		// A selection is a delete, not a change of the block.
		expect(run(buildState('## Title', 1, 3), headingToParagraph).ran).toBe(false)
	})
})

/**
 * Puts the caret at the end of the first block whose text is `text`, moves its
 * list item, and gives if the command took the key, and the Markdown after it.
 */
function moveItem(source: string, text: string, direction: 'sink' | 'lift'): [boolean, string] {
	let state = EditorState.create({ doc: parseMarkdown(source) })

	let caret = -1

	state.doc.descendants((node, pos) => {
		if (caret < 0 && node.isTextblock && node.textContent === text) caret = pos + node.nodeSize - 1
	})

	state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, caret)))

	const ran = moveListItems(direction)(state, (tr) => {
		state = state.apply(tr)
	})

	return [ran, serializeMarkdown(state.doc)]
}

describe('the list moves', () => {
	it.each([
		['- a\n- b', 'b', 'sink', '- a\n  - b'],
		['- a\n  - b', 'b', 'lift', '- a\n- b'],
		['1. a\n2. b\n3. c', 'b', 'sink', '1. a\n   1. b\n2. c'],
		['- a\n- b', 'b', 'lift', '- a\n\nb'],
	])('moves the item of %j at %j on %s', (source, text, direction, markdown) => {
		expect(moveItem(source, text, direction as 'sink' | 'lift')).toEqual([true, markdown])
	})

	// The key does not go to the browser, where `$mod+[` can go back a page.
	it('takes the key in a list where the item cannot move', () => {
		expect(moveItem('- a\n- b', 'a', 'sink')).toEqual([true, '- a\n- b'])
	})

	it('moves the items of a selection of the whole doc, and takes the key', () => {
		let state = selectAll('- a\n- b')

		const ran = (direction: 'sink' | 'lift') =>
			moveListItems(direction)(state, (tr) => {
				state = state.apply(tr)
			})

		// The first item cannot move in.
		expect(ran('sink')).toBe(true)

		expect(serializeMarkdown(state.doc)).toBe('- a\n- b')

		expect(ran('lift')).toBe(true)

		expect(serializeMarkdown(state.doc)).toBe('a\n\nb')
	})

	it.each(['sink', 'lift'] as const)(
		'leaves the key to the browser out of a list on %s',
		(direction) => {
			expect(moveItem('a', 'a', direction)).toEqual([false, 'a'])
		},
	)
})
