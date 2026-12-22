import type { Node as ProseMirrorNode } from 'prosemirror-model'
import { EditorState, Selection, TextSelection } from 'prosemirror-state'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { Wysiwyg, WysiwygToolbar } from '../../modules/wysiwyg'
import { isLinkActive, wysiwygCommands } from '../../modules/wysiwyg/engine/wysiwyg-commands'
import { markdownDoc } from '../../modules/wysiwyg/engine/wysiwyg-markdown/doc'
import { parseMarkdown } from '../../modules/wysiwyg/engine/wysiwyg-markdown/parse'
import type { WysiwygAction } from '../../modules/wysiwyg/types'
import { readSelection } from '../../modules/wysiwyg/wysiwyg-early-input'
import { docActive, markupActive } from '../../modules/wysiwyg/wysiwyg-markup-active'
import { renderUI, screen } from '../helpers'

const ACTIONS: readonly WysiwygAction[] = [
	'bold',
	'italic',
	'strike',
	'heading1',
	'heading2',
	'heading3',
	'code',
	'link',
	'bulletList',
	'orderedList',
	'quote',
	'codeBlock',
]

/** A value with each mark, nested marks, each block, and a line break. */
const VALUE = [
	'**Launch** is *on **Fri**day* and ~~late~~.',
	'',
	'# One',
	'',
	'#### Four',
	'',
	'- Ship the `v2` flag and [docs](https://example.com) **[now](https://example.com)**',
	'  1. inner *item*',
	'',
	'> Ask **the team**\\',
	'> today',
	'',
	'```',
	'code **not bold**',
	'```',
	'',
	'## Two `x`',
].join('\n')

/** The state of the editor for each action, from the active tests of the engine. */
function engineState(state: EditorState): Record<WysiwygAction, boolean> {
	return Object.fromEntries(
		ACTIONS.map((action) => [
			action,
			action === 'link' ? isLinkActive(state) : wysiwygCommands[action].active(state),
		]),
	) as Record<WysiwygAction, boolean>
}

/** The state of the markup for each action. */
function markupState(root: Element): Record<WysiwygAction, boolean> {
	return Object.fromEntries(
		ACTIONS.map((action) => [action, markupActive(root, action)]),
	) as Record<WysiwygAction, boolean>
}

/** The position in the doc of the start of each text block, in its order. */
function blockStarts(doc: ProseMirrorNode): number[] {
	const starts: number[] = []

	doc.descendants((node, pos) => {
		if (!node.isTextblock) return true

		starts.push(pos + 1)

		return false
	})

	return starts
}

/** Each point in the text nodes of the markup. */
function textPoints(root: Element): { node: Node; offset: number }[] {
	const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT)

	const points: { node: Node; offset: number }[] = []

	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		for (let offset = 0; offset <= (node.nodeValue ?? '').length; offset++) {
			points.push({ node, offset })
		}
	}

	return points
}

afterEach(() => document.getSelection()?.removeAllRanges())

describe('the state of the toolbar before the editor loads', () => {
	// The case compares the state of the editor at each caret and each sampled
	// range in one synchronous body. On a machine under load, as when a hook runs
	// the ui and app suites at once, it can pass the budget of a case. A flat,
	// wide limit fails only work that is far too slow, not work that waits for a
	// core.
	it('is the state of the editor at each caret and range of the markup', {
		timeout: 30_000,
	}, () => {
		renderUI(<Wysiwyg aria-label="Notes" defaultValue={VALUE} />)

		const root = screen.getByRole('textbox', { name: 'Notes' })

		expect(root).not.toHaveClass('ProseMirror')

		const doc = parseMarkdown(VALUE)

		const starts = blockStarts(doc)

		const selection = document.getSelection() as globalThis.Selection

		// With no selection in the markup, the editor puts its caret at the start.
		expect(markupState(root)).toEqual(
			engineState(EditorState.create({ doc, selection: Selection.atStart(doc) })),
		)

		// The points in the code of a code block are out of the mark tests, but
		// the block tests read them.
		const points = textPoints(root).filter((point) => root.contains(point.node))

		const position = (point: { node: Node; offset: number }) => {
			selection.collapse(point.node, point.offset)

			const { anchor } = readSelection(root)

			if (!anchor) throw new Error('The point is not in a text block.')

			return (starts[anchor.block] as number) + anchor.offset
		}

		const positions = points.map(position)

		expect(new Set(positions).size).toBeGreaterThan(100)

		// Each caret.
		points.forEach((point, index) => {
			selection.collapse(point.node, point.offset)

			const state = EditorState.create({
				doc,
				selection: TextSelection.create(doc, positions[index] as number),
			})

			expect({ at: positions[index], ...markupState(root) }).toEqual({
				at: positions[index],
				...engineState(state),
			})
		})

		// A range between each pair of a sample of the points, in each direction.
		const sample = points.filter((_, index) => index % 5 === 0)

		for (const anchor of sample) {
			for (const head of sample) {
				selection.setBaseAndExtent(anchor.node, anchor.offset, head.node, head.offset)

				const from = positions[points.indexOf(anchor)] as number

				const to = positions[points.indexOf(head)] as number

				const state = EditorState.create({
					doc,
					selection: TextSelection.create(doc, from, to),
				})

				expect({ from, to, ...markupState(root) }).toEqual({ from, to, ...engineState(state) })
			}
		}
	})

	it.for([
		VALUE,
		'[docs](https://example.com) here',
		'- one\n  1. two',
		'> quote',
		'```\ncode\n```',
		'### Three',
		'`v2` flag',
		'---\n\n**b**',
		'| a |\n| --- |\n\n## Two',
		'---\n\n```\ncode\n```',
		'> ---\n\n- b',
		'',
	])('reads the state at the start of the doc of %j for the server render', (source) => {
		const doc = parseMarkdown(source)

		const state = engineState(EditorState.create({ doc, selection: Selection.atStart(doc) }))

		const read = Object.fromEntries(
			ACTIONS.map((action) => [action, docActive(markdownDoc(source), action)]),
		)

		expect(read).toEqual(state)

		renderUI(<Wysiwyg aria-label="Notes" defaultValue={source} />)

		expect(markupState(screen.getByRole('textbox', { name: 'Notes' }))).toEqual(state)
	})

	it('reads a caret in the text after an atom at the start of the doc', () => {
		renderUI(<Wysiwyg aria-label="Notes" defaultValue={'---\n\n**b**'} />)

		const root = screen.getByRole('textbox', { name: 'Notes' })

		document.getSelection()?.collapse(textPoints(root)[0]?.node ?? null, 1)

		expect(markupActive(root, 'bold')).toBe(true)
	})

	it('presses the buttons that the editor presses in the server render', () => {
		const html = renderToString(
			<Wysiwyg aria-label="Notes" defaultValue="**Launch** is on *Friday*.">
				<WysiwygToolbar actions={['bold', 'italic']} />
			</Wysiwyg>,
		)

		const markup = document.createElement('div')

		markup.innerHTML = html

		const pressed = (name: string) =>
			markup.querySelector(`[aria-label="${name}"]`)?.getAttribute('aria-pressed')

		expect(pressed('Bold')).toBe('true')

		expect(pressed('Italic')).toBe('false')
	})

	it('presses the buttons that the editor presses from the first paint', () => {
		renderUI(
			<Wysiwyg
				aria-label="Notes"
				defaultValue={'**Launch** is on *Friday*.\n\n- Ship the `v2` flag'}
			>
				<WysiwygToolbar actions={['bold', 'italic', 'code', 'bulletList']} />
			</Wysiwyg>,
		)

		expect(screen.getByRole('textbox')).not.toHaveClass('ProseMirror')

		// The editor puts its caret at the start of the doc, in the bold text.
		expect(screen.getByRole('button', { name: 'Bold' })).toBePressed()

		expect(screen.getByRole('button', { name: 'Italic' })).toBeUnpressed()

		expect(screen.getByRole('button', { name: 'Code' })).toBeUnpressed()

		expect(screen.getByRole('button', { name: 'Bulleted list' })).toBeUnpressed()
	})
})
