import { baseKeymap, chainCommands, exitCode, newlineInCode } from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import { undoInputRule } from 'prosemirror-inputrules'
import { keymap } from 'prosemirror-keymap'
import { Slice } from 'prosemirror-model'
import { splitListItem } from 'prosemirror-schema-list'
import { type Command, EditorState, TextSelection, type Transaction } from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import type { MarkdownRange } from '../../components/markdown/markdown-ranges'
import { isComposing } from '../../utilities/is-composing'
import { focusFromInput } from '../../utilities/last-input'
import { sameFields } from '../../utilities/same-elements'
import { caretBlock, replaceInBlock } from './engine/wysiwyg-block'
import {
	exitCodeDown,
	exitCodeOnEmptyLine,
	headingLevel,
	headingToParagraph,
	isHeadingActive,
	isLinkActive,
	linkDraft,
	linkRange,
	moveListItems,
	pasteLink,
	setHeadingLevel,
	setLink,
	wysiwygCommands,
} from './engine/wysiwyg-commands'
import { cancelLink } from './engine/wysiwyg-dom'
import {
	adoptEarlyInput,
	replayEarlyInput,
	selectEarlyMove,
	wysiwygEarlyMoves,
} from './engine/wysiwyg-early'
import { HELD, wysiwygHeld } from './engine/wysiwyg-held'
import { fenceOnEnter, linkThen, wysiwygInputRules } from './engine/wysiwyg-input-rules'
import { parseMarkdown } from './engine/wysiwyg-markdown/parse'
import { serializeMarkdown, serializeMarkdownRanges } from './engine/wysiwyg-markdown/serialize'
import { holdsRange, wysiwygRanges } from './engine/wysiwyg-ranges'
import { isEmptyDoc, schema } from './engine/wysiwyg-schema'
import type {
	WysiwygAction,
	WysiwygBlock,
	WysiwygBlockRange,
	WysiwygHeadingLevel,
	WysiwygToggleAction,
} from './types'
import {
	formatAction,
	WYSIWYG_ACTIONS,
	type WysiwygShortcut,
	wysiwygActions,
	wysiwygHeadingLevels,
	wysiwygListShortcuts,
} from './wysiwyg-actions'
import type { WysiwygEarlyField, WysiwygEarlyItem } from './wysiwyg-early-input'

/**
 * The settings of an editor that the field can change while it lives.
 *
 * @internal
 */
export type WysiwygEditorProps = {
	/**
	 * The attributes of the editable element: its role, its ARIA, and its
	 * classes. The editor adds `data-empty` while the doc is empty.
	 */
	attributes: Record<string, string>
	editable: boolean
	/** Fires with the Markdown of the doc and its ranges after each change of the doc. */
	onChange: (markdown: string, ranges: MarkdownRange[]) => void
	/**
	 * Fires after each new state, so the toolbar can read the active actions,
	 * and when the field takes or loses the focus.
	 */
	onUpdate: () => void
	/**
	 * Enter calls it, and Shift+Enter then does what Enter does without it.
	 * Without it, Enter splits the block, continues a list, or adds a line to a
	 * code block, and Shift+Enter breaks the line. Enter after a fence, such as
	 * ```` ```js ````, makes a code block, and does not call it. A new line on an empty last
	 * line of a code block leaves the block.
	 */
	onEnter: (() => void) | undefined
	/** Runs first on each key. A handler that cancels the key stops the editor. */
	onKeyDown: ((event: KeyboardEvent) => void) | undefined
	/**
	 * Runs on the link shortcut, and opens the link dialog. It gives `false`
	 * when no toolbar has a link button, and the key then goes on.
	 */
	onLink: () => boolean
}

/**
 * The editor of a Wysiwyg field: the ProseMirror view and the Markdown
 * bridge. The field loads this module after it mounts, so a page with no
 * field loads no editor.
 *
 * @internal
 */
export type WysiwygEditor = {
	view: EditorView
	/**
	 * Moves the focus to the field. A field that takes no edit takes the focus
	 * too, as on its tab stop, though the view of ProseMirror focuses only an
	 * editable field.
	 */
	focus: () => void
	/**
	 * Puts the caret at the text nearest to a point of the viewport, and moves
	 * the focus to the field, as a press at that point does. A field that takes
	 * no edit only takes the focus.
	 */
	focusAt: (left: number, top: number) => void
	/** Gives the editor new settings. */
	update: (props: WysiwygEditorProps) => void
	/**
	 * Replaces the doc with a Markdown source and its ranges, and starts a new
	 * undo history.
	 */
	setValue: (markdown: string, ranges: readonly MarkdownRange[]) => void
	/** Runs a toggle action on the selection. */
	run: (action: WysiwygToggleAction) => boolean
	/** Whether an action is on at the selection. */
	isActive: (action: WysiwygAction) => boolean
	/** Gives the text blocks of the selection a level of the heading rail. */
	setHeading: (level: WysiwygHeadingLevel) => boolean
	/** The level of the heading rail that the selection has, or `null`. */
	headingLevel: () => WysiwygHeadingLevel | null
	/** Whether the text blocks of the selection can take a level of the heading rail. */
	canSetHeading: (level: WysiwygHeadingLevel) => boolean
	/**
	 * Sets the text and the link of the selection, or of the link at a caret,
	 * and moves the focus back to the field. An empty URL removes the link.
	 */
	link: (href: string, text: string) => void
	/** The text and the URL of the selection, or of the link at a caret. */
	linkDraft: () => { text: string; href: string }
	/**
	 * Marks the range of the link action while the focus is in the link
	 * dialog. `false` removes the mark.
	 */
	hold: (held: boolean) => void
	/** The text block that holds a collapsed caret, or `null`. */
	block: () => WysiwygBlock | null
	/** Replaces a span of that block, and marks `range` in the new text. */
	replace: (from: number, to: number, text: string, range?: WysiwygBlockRange) => void
	/**
	 * Takes the text and the selection of the markup before the load, which
	 * the reader edited. The doc must be the doc that the markup drew.
	 */
	adopt: (field: WysiwygEarlyField) => void
	/** Runs an input that the field held before the load. */
	replay: (item: WysiwygEarlyItem) => void
	/**
	 * Puts the selection where the reader moved it before the load, at the
	 * move of index `move` of the markup that the editor took.
	 */
	select: (move: number) => void
	destroy: () => void
}

/**
 * Moves the focus to the view. A view that takes no edit takes the focus too,
 * as on its tab stop, though ProseMirror focuses only an editable view.
 *
 * @remarks ProseMirror reads a caret that goes back to the start of the doc
 * just after a focus as a reset of the browser, and it puts back its own
 * selection. The patch of `prosemirror-view` stops that read at the first key
 * after the focus, so a Home key just after this call moves the caret.
 */
function focusView(view: EditorView): void {
	if (!view.editable) {
		focusFromInput(view.dom, { preventScroll: true })

		return
	}

	// ProseMirror gives no focus options, so the view gets the focus first. Its
	// own call then only puts back its selection.
	focusFromInput(view.dom, { preventScroll: true })

	// biome-ignore lint/plugin/no-bare-focus-call: the view has the focus, so this call only puts back the selection of ProseMirror
	view.focus()
}

/**
 * The ProseMirror key name of a shortcut. A letter with Shift is upper case,
 * as the key of the event is.
 *
 * @internal
 */
function keyName({ shift, alt, key }: WysiwygShortcut): string {
	return `Mod-${shift ? 'Shift-' : ''}${alt ? 'Alt-' : ''}${shift ? key : key.toLowerCase()}`
}

/** A line break, as a hard break node. @internal */
const breakLine: Command = (state, dispatch) => {
	dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView())

	return true
}

/**
 * Creates the editor of a field, and appends its editable element to `host`.
 *
 * @internal
 */
export function createWysiwygEditor(
	host: HTMLElement,
	value: string,
	ranges: readonly MarkdownRange[],
	initial: WysiwygEditorProps,
): WysiwygEditor {
	let props = initial

	const actionKeys: Record<string, Command> = {}

	for (const action of WYSIWYG_ACTIONS) {
		const { shortcut } = wysiwygActions[action]

		// Heading has no key: each level has its own.
		if (!shortcut || action === 'heading') continue

		actionKeys[keyName(shortcut)] =
			action === 'link' ? () => props.onLink() : wysiwygCommands[action].run
	}

	for (const { level, shortcut } of wysiwygHeadingLevels) {
		actionKeys[keyName(shortcut)] = setHeadingLevel(level)
	}

	actionKeys[keyName(wysiwygListShortcuts.sink)] = moveListItems('sink')

	actionKeys[keyName(wysiwygListShortcuts.lift)] = moveListItems('lift')

	// A new block, so a Markdown shortcut such as `- ` works after the key. With
	// `onEnter`, Shift+Enter takes this command, as a chat composer does. After a
	// fence, such as ```js, it makes a code block. In a code block, it adds a
	// line, and on an empty last line it leaves the block. A web address before
	// the caret takes its link first, as before a space.
	const newBlock = linkThen(
		chainCommands(
			fenceOnEnter,
			exitCodeOnEmptyLine,
			newlineInCode,
			splitListItem(schema.nodes.list_item),
			baseKeymap.Enter as Command,
		),
	)

	const enterKeys: Record<string, Command> = {
		Enter: (state, dispatch, view) => {
			if (!props.onEnter) return newBlock(state, dispatch, view)

			// A fence line is not a message to send. Enter makes its code block.
			if (fenceOnEnter(state, dispatch)) return true

			props.onEnter()

			return true
		},
		'Shift-Enter': (state, dispatch, view) =>
			props.onEnter
				? newBlock(state, dispatch, view)
				: linkThen(chainCommands(exitCode, breakLine))(state, dispatch, view),
	}

	// The field reports each new state, and a reader of the caret, such as a
	// picker, follows the focus too.
	const report = () => {
		props.onUpdate()

		return false
	}

	const state = EditorState.create({
		doc: parseMarkdown(value, ranges),
		plugins: [
			wysiwygRanges(),
			wysiwygHeld(),
			wysiwygEarlyMoves(),
			wysiwygInputRules(),
			history(),
			keymap({
				...actionKeys,
				...enterKeys,
				ArrowDown: exitCodeDown,
				'Mod-z': undo,
				'Mod-Shift-Z': redo,
				'Mod-y': redo,
				Backspace: chainCommands(undoInputRule, headingToParagraph),
			}),
			keymap(baseKeymap),
		],
	})

	const view: EditorView = new EditorView(host, {
		state,
		attributes: (current) =>
			isEmptyDoc(current.doc) ? { ...props.attributes, 'data-empty': '' } : props.attributes,
		editable: () => props.editable,
		handleKeyDown: (_, event) => {
			if (isComposing(event)) return false

			props.onKeyDown?.(event)

			return event.defaultPrevented
		},
		handleDOMEvents: {
			// ProseMirror takes a press from the browser and draws the selection
			// itself, but only in a view that takes edits. A read-only field leaves
			// the press to the browser, so the reader can select its text.
			mousedown: () => !props.editable,
			// ProseMirror cancels each Escape, though it does nothing with it, so a
			// dialog or a popup over the field would not close on it. The field runs
			// the key handlers of an Escape, as for any key, and leaves the rest to
			// the page.
			keydown: (view, event) => {
				if (event.key !== 'Escape' || !view.editable) return false

				if (view.someProp('handleKeyDown', (handle) => handle(view, event))) event.preventDefault()

				return true
			},
			// A link in the field does not navigate. A press puts the caret in its
			// text, or selects in a read-only field.
			click: (_, event) => cancelLink(event),
			auxclick: (_, event) => cancelLink(event),
			focus: report,
			blur: report,
			// The edit menu of iOS and the format keys of some keyboards send these.
			beforeinput: (_, event) => {
				const action = formatAction((event as InputEvent).inputType)

				if (!action) return false

				event.preventDefault()

				wysiwygCommands[action].run(view.state, view.dispatch)

				return true
			},
		},
		// A URL pasted over selected text links the text.
		handlePaste: (view, event) =>
			pasteLink(event.clipboardData?.getData('text/plain') ?? '')(view.state, view.dispatch),
		// Plain text that the reader pastes is Markdown. ProseMirror pastes text in
		// a code block as it is, and does not call this parser for it.
		clipboardTextParser: (text) => Slice.maxOpen(parseMarkdown(text).content),
		clipboardTextSerializer: (slice) => {
			const doc = schema.topNodeType.createAndFill(null, slice.content)

			return doc ? serializeMarkdown(doc) : slice.content.textBetween(0, slice.content.size, '\n\n')
		},
		dispatchTransaction: (tr: Transaction) => {
			const next = view.state.apply(tr)

			view.updateState(next)

			if (tr.docChanged) {
				const out = serializeMarkdownRanges(next.doc, holdsRange(next))

				props.onChange(out.markdown, out.ranges)
			}

			props.onUpdate()
		},
	})

	return {
		view,
		update: (next) => {
			// The view draws only the attributes and the editable state. The other
			// settings are read at each event, so a change of them needs no redraw.
			const redraw =
				next.editable !== props.editable || !sameFields(next.attributes, props.attributes)

			props = next

			if (redraw) view.setProps({})
		},
		focus: () => focusView(view),
		focusAt: (left, top) => {
			const hit = view.editable ? view.posAtCoords({ left, top }) : null

			if (hit) {
				const $pos = view.state.doc.resolve(hit.pos)

				view.dispatch(view.state.tr.setSelection(TextSelection.near($pos)))
			}

			focusView(view)
		},
		setValue: (markdown, next) => {
			const doc = parseMarkdown(markdown, next)

			const tr = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content)

			// A new state, so the set starts a new undo history. An undo then does
			// not bring back the text and the ranges of the doc before the set, and
			// the old history does not stay in memory.
			view.updateState(
				EditorState.create({ doc: tr.doc, selection: tr.selection, plugins: view.state.plugins }),
			)

			props.onUpdate()
		},
		run: (action) => wysiwygCommands[action].run(view.state, view.dispatch, view),
		isActive: (action) => {
			if (action === 'link') return isLinkActive(view.state)

			if (action === 'heading') return isHeadingActive(view.state)

			return wysiwygCommands[action].active(view.state)
		},
		setHeading: (level) => setHeadingLevel(level)(view.state, view.dispatch, view),
		headingLevel: () => headingLevel(view.state),
		canSetHeading: (level) => setHeadingLevel(level)(view.state),
		link: (href, text) => {
			setLink(href, text)(view.state, view.dispatch, view)

			focusView(view)
		},
		linkDraft: () => linkDraft(view.state),
		hold: (held) => {
			// The field can go before the dialog does.
			if (view.isDestroyed) return

			view.dispatch(view.state.tr.setMeta(HELD, held ? linkRange(view.state) : null))
		},
		block: () => caretBlock(view.state),
		replace: (from, to, text, range) => {
			const tr = replaceInBlock(view.state, from, to, text, range)

			if (tr) view.dispatch(tr)
		},
		adopt: (field) => adoptEarlyInput(view, field),
		replay: (item) => replayEarlyInput(view, item),
		select: (move) => selectEarlyMove(view, move),
		destroy: () => view.destroy(),
	}
}
