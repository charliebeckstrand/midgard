import { createRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Control } from '../../components/control'
import { Field, Label } from '../../components/fieldset'
import { Input } from '../../components/input'
import type { MarkdownRange } from '../../components/markdown/markdown-ranges'
import { Form } from '../../modules/form'
import type { WysiwygHandle } from '../../modules/wysiwyg'
import { Wysiwyg, WysiwygSkeleton, WysiwygToolbar } from '../../modules/wysiwyg'
import { useWysiwyg } from '../../modules/wysiwyg/context'
import { readSelection } from '../../modules/wysiwyg/wysiwyg-early-input'
import { PortalContext } from '../../primitives/portal/context'
import { HeadlessProvider } from '../../providers/headless'
import { omote } from '../../recipes/kiso'
import { createFixedStore } from '../../utilities/emitter'
import { act, bySlot, fireEvent, getSlot, renderUI, screen, waitFor, within } from '../helpers'
import { FieldProbe, getFieldProbe } from '../helpers/field-probe'

/** The class of the control frame of `node`, in a glass context with `glass`. */
function frameClass(node: React.ReactElement, glass = false): string {
	return getSlot(renderUI(node, { glass }).container, 'control-frame').className
}

/** Loads the editor through the first focus of the field, and gives its editable element. */
async function loadEditor(): Promise<HTMLElement> {
	fireEvent.focus(screen.getByRole('textbox'))

	await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

	return screen.getByRole('textbox')
}

describe('Wysiwyg', () => {
	it('renders a named, multiline textbox', () => {
		renderUI(
			<Field>
				<Label>Notes</Label>
				<Wysiwyg placeholder="Add notes" />
			</Field>,
		)

		const field = screen.getByRole('textbox', { name: 'Notes' })

		expect(field).toHaveAttribute('aria-multiline', 'true')

		expect(field).toHaveAttribute('aria-placeholder', 'Add notes')

		expect(field).toHaveAttribute('data-empty')
	})

	it('takes the focus on a click of its Label, also when another name wins', async () => {
		renderUI(
			<Field>
				<Label>Notes</Label>
				<Wysiwyg aria-label="Release notes" />
			</Field>,
		)

		const field = () => screen.getByRole('textbox', { name: 'Release notes' })

		expect(field()).not.toHaveAttribute('aria-labelledby')

		fireEvent.click(screen.getByText('Notes'))

		await waitFor(() => expect(field()).toHaveFocus())
	})

	it('gives the placeholder as a CSS string, with a line break as an escape', () => {
		const { container } = renderUI(<Wysiwyg aria-label="Notes" placeholder={'A "B" \\ c\nd'} />)

		expect(getSlot(container, 'wysiwyg').style.getPropertyValue('--wysiwyg-placeholder')).toBe(
			'"A \\22 B\\22  \\5c  c\\a d"',
		)
	})

	it.each([
		['before the editor loads', false],
		['after the editor loads', true],
	])('puts enterKeyHint and required on the field %s', async (_, loaded) => {
		renderUI(<Wysiwyg aria-label="Message" enterKeyHint="send" required />)

		const field = loaded ? await loadEditor() : screen.getByRole('textbox')

		expect(field).toHaveAttribute('enterkeyhint', 'send')

		expect(field).toHaveAttribute('aria-required', 'true')
	})

	it('takes required from an enclosing Control', () => {
		renderUI(
			<Control required>
				<Wysiwyg aria-label="Notes" />
			</Control>,
		)

		expect(screen.getByRole('textbox')).toHaveAttribute('aria-required', 'true')
	})

	it('takes the variant of an enclosing Control', () => {
		expect(
			frameClass(
				<Control variant="soft">
					<Wysiwyg aria-label="Notes" />
				</Control>,
			),
		).toBe(frameClass(<Wysiwyg aria-label="Notes" variant="soft" />))
	})

	it('takes the glass surface in a glass context', () => {
		expect(frameClass(<Wysiwyg aria-label="Notes" />, true).split(' ')).toEqual(
			expect.arrayContaining(omote.glass),
		)
	})

	it('keeps a field with value={null} controlled and empty until the parent sets a value', async () => {
		const handle = createRef<WysiwygHandle>()

		const onValueChange = vi.fn()

		const { rerender } = renderUI(
			<Wysiwyg ref={handle} aria-label="Notes" value={null} onValueChange={onValueChange} />,
		)

		const field = await loadEditor()

		expect(field).toHaveAttribute('data-empty')

		// The parent keeps null, so the field refuses the edit, as a controlled field does.
		act(() => handle.current?.replace(0, 0, 'Typed'))

		expect(onValueChange).toHaveBeenLastCalledWith('Typed', [])

		expect(field).toHaveAttribute('data-empty')

		rerender(<Wysiwyg aria-label="Notes" value="**Set**" />)

		expect(within(field).getByText('Set').tagName).toBe('STRONG')
	})

	it('shows the value of the Form field of its name', async () => {
		renderUI(
			<Form defaultValues={{ notes: '**Hi**' }}>
				<Wysiwyg aria-label="Notes" name="notes" />
				<FieldProbe name="notes" />
			</Form>,
		)

		const field = await loadEditor()

		expect(within(field).getByText('Hi').tagName).toBe('STRONG')

		expect(getFieldProbe('notes')).toHaveTextContent('**Hi**')
	})

	it('shows the error of the Form field of its name', async () => {
		const required = (value: unknown) => (value ? undefined : 'Required')

		renderUI(
			<Form defaultValues={{ notes: '' }} validate={{ notes: required }}>
				<Wysiwyg aria-label="Notes" name="notes" />
				<FieldProbe name="notes" />
				<Button type="submit">Send</Button>
			</Form>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Send' }))

		await waitFor(() => expect(getFieldProbe('notes')).toHaveAttribute('data-error', 'Required'))

		expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true')
	})

	it('shows the formatting of the value before the editor loads, and loads it on focus', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="**Launch**">
				<WysiwygToolbar actions={['bold']} />
			</Wysiwyg>,
		)

		const field = screen.getByRole('textbox', { name: 'Notes' })

		// The markup takes input before the load: the browser makes the edits of its text.
		expect(field).not.toHaveClass('ProseMirror')

		expect(field).toHaveAttribute('contenteditable', 'true')

		expect(field).toHaveAttribute('tabindex', '0')

		// The markup before the load draws the formatting, as the editor does.
		expect(within(field).getByText('Launch').tagName).toBe('STRONG')

		// The toolbar is ready from the first paint.
		const bold = screen.getByRole('button', { name: 'Bold' })

		expect(bold).not.toHaveAttribute('aria-disabled')

		// The markup gives the state of the caret that the editor puts at the
		// start, in the bold text.
		expect(bold).toBePressed()

		// The focus of the markup loads the editor at once.
		act(() => field.focus())

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

		const editor = screen.getByRole('textbox')

		// The editor takes the focus of the markup that it replaces.
		expect(editor).toHaveFocus()

		expect(editor).toHaveTextContent('Launch')

		// The caret starts in the bold text, so the button stays on.
		await waitFor(() => expect(bold).toBePressed())
	})

	it('runs a press of a toolbar button before the load when the editor comes', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text" onValueChange={onValueChange}>
				<WysiwygToolbar actions={['quote', 'codeBlock']} />
			</Wysiwyg>,
		)

		expect(screen.getByRole('textbox')).not.toHaveClass('ProseMirror')

		// Two presses before the load start it, and wait for the editor in their order.
		fireEvent.click(screen.getByRole('button', { name: 'Quote' }))

		fireEvent.click(screen.getByRole('button', { name: 'Code block' }))

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

		expect(onValueChange).toHaveBeenLastCalledWith('> ```\n> Text\n> ```', [])

		expect(screen.getByRole('button', { name: 'Quote' })).toBePressed()
	})

	it('opens the link dialog from a press before the load when the editor comes', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		expect(screen.getByRole('textbox', { name: 'Notes' })).toHaveClass('ProseMirror')

		await waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'Text' })).toHaveFocus())
	})

	it('opens no link dialog from a press before the load where no link can go', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue={'```\ncode\n```'}>
				<WysiwygToolbar actions={['link', 'quote']} />
			</Wysiwyg>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		// The press after it shows when the editor ran the first one.
		fireEvent.click(screen.getByRole('button', { name: 'Quote' }))

		await waitFor(() => expect(screen.getByRole('button', { name: 'Quote' })).toBePressed())

		expect(screen.getByRole('textbox')).toHaveClass('ProseMirror')

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	// Firefox puts the ends of a selection of the whole field on its element.
	it.each([
		['of the whole field', 0, 3, { block: 0, offset: 0 }, { block: 2, offset: 5 }],
		['of one block', 1, 2, { block: 1, offset: 0 }, { block: 1, offset: 3 }],
		['from its end to its start', 2, 0, { block: 1, offset: 3 }, { block: 0, offset: 0 }],
		['that is a caret', 1, 1, null, null],
	])(
		'reads a selection %s with its ends on the field before the load',
		(_, from, to, anchor, head) => {
			renderUI(<Wysiwyg aria-label="Notes" defaultValue={'one\n\ntwo\n\nthree'} />)

			const field = screen.getByRole('textbox')

			getSelection()?.setBaseAndExtent(field, from, field, to)

			expect(readSelection(field)).toEqual({ anchor, head })
		},
	)

	it('reads a selection with one end on the field before the load', () => {
		renderUI(<Wysiwyg aria-label="Notes" defaultValue={'one\n\ntwo\n\nthree'} />)

		const field = screen.getByRole('textbox')

		getSelection()?.setBaseAndExtent(field.querySelector('p')?.firstChild as Node, 1, field, 2)

		expect(readSelection(field)).toEqual({
			anchor: { block: 0, offset: 1 },
			head: { block: 1, offset: 3 },
		})
	})

	it('draws a link before the editor loads that a press does not follow', () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Read the [guide](https://example.com/guide)" />,
		)

		const link = within(screen.getByRole('textbox', { name: 'Notes' })).getByText('guide')

		expect(link).toHaveAttribute('href', 'https://example.com/guide')

		expect(link).toHaveAttribute('tabindex', '-1')

		// `dispatchEvent` gives false for a canceled event.
		expect(fireEvent.click(link)).toBe(false)

		expect(
			fireEvent(link, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })),
		).toBe(false)
	})

	it('shows the formatting of the source once the editor loads', async () => {
		renderUI(<Wysiwyg aria-label="Notes" defaultValue={'**Launch** is on *Friday*.\n\n- One'} />)

		const field = await loadEditor()

		expect(field).toHaveAttribute('contenteditable', 'true')

		expect(within(field).getByText('Launch').tagName).toBe('STRONG')

		expect(within(field).getByText('Friday').tagName).toBe('EM')

		expect(within(field).getByRole('listitem')).toHaveTextContent('One')

		expect(field).not.toHaveAttribute('data-empty')
	})

	it('draws no markup before the editor when the engine loaded before the mount', async () => {
		const first = renderUI(<Wysiwyg aria-label="First" defaultValue="One" />)

		await loadEditor()

		first.unmount()

		const observer = new MutationObserver(() => undefined)

		observer.observe(document.body, { childList: true, subtree: true })

		renderUI(<Wysiwyg aria-label="Second" defaultValue="**Two**" />)

		// The markup before the editor would go when the editor replaces it.
		const removed = observer
			.takeRecords()
			.flatMap((record) => [...record.removedNodes])
			.filter((node) => node instanceof HTMLElement && node.getAttribute('role') === 'textbox')

		observer.disconnect()

		expect(removed).toEqual([])

		expect(screen.getByRole('textbox', { name: 'Second' })).toHaveClass('ProseMirror')
	})

	it('keeps the name, the description, and the validation state on the editor', async () => {
		renderUI(
			<Field severity="error">
				<Label>Steps</Label>
				<Wysiwyg aria-describedby="hint" />
			</Field>,
		)

		const field = await loadEditor()

		expect(field).toHaveAccessibleName('Steps')

		expect(field).toHaveAttribute('aria-invalid', 'true')

		expect(field.getAttribute('aria-describedby')).toContain('hint')
	})

	it.for([
		['an editable', {}],
		['a read-only', { readOnly: true }],
	] as const)('moves the focus to %s field on a click of the Label', async ([, lock]) => {
		renderUI(
			<Field>
				<Label>Notes</Label>
				<Wysiwyg defaultValue="Text" {...lock} />
			</Field>,
		)

		fireEvent.click(screen.getByText('Notes'))

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus())

		// A second click finds the editor loaded, and focuses it again.
		act(() => screen.getByRole('textbox').blur())

		fireEvent.click(screen.getByText('Notes'))

		expect(screen.getByRole('textbox')).toHaveFocus()
	})

	it('keeps the focus of a read-only field when the editor loads', async () => {
		renderUI(<Wysiwyg aria-label="Guide" defaultValue="Text" readOnly />)

		act(() => screen.getByRole('textbox').focus())

		await waitFor(() => expect(screen.getByRole('textbox')).toHaveClass('ProseMirror'))

		expect(screen.getByRole('textbox')).toHaveFocus()
	})

	it('replaces the doc when the controlled value changes', async () => {
		const { rerender } = renderUI(<Wysiwyg aria-label="Notes" value="First" />)

		const field = await loadEditor()

		rerender(<Wysiwyg aria-label="Notes" value="**Second**" />)

		expect(within(field).getByText('Second').tagName).toBe('STRONG')

		expect(field).not.toHaveTextContent('First')
	})

	it('calls onEnter on Enter, and does not split the block', async () => {
		const onEnter = vi.fn()

		const onValueChange = vi.fn()

		renderUI(
			<Wysiwyg
				aria-label="Message"
				defaultValue="Hello"
				onEnter={onEnter}
				onValueChange={onValueChange}
			/>,
		)

		const field = await loadEditor()

		fireEvent.keyDown(field, { key: 'Enter' })

		expect(onEnter).toHaveBeenCalledTimes(1)

		expect(onValueChange).not.toHaveBeenCalled()
	})

	it.for([false, true])(
		'leaves Escape to the page, so a dialog or a popup closes on it, unless onKeyDown cancels it (%s)',
		async (cancel) => {
			const onKeyDown = vi.fn((event: KeyboardEvent) => {
				if (cancel) event.preventDefault()
			})

			renderUI(<Wysiwyg aria-label="Notes" defaultValue="Text" onKeyDown={onKeyDown} />)

			const field = await loadEditor()

			// fireEvent gives false for a key that a handler cancels.
			expect(fireEvent.keyDown(field, { key: 'Escape', keyCode: 27 })).toBe(!cancel)

			expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
		},
	)

	it('reads only: no edit, a tab stop, and disabled toolbar buttons that show no action as on', async () => {
		renderUI(
			<Wysiwyg aria-label="Guide" defaultValue="**Bold**" readOnly>
				<WysiwygToolbar actions={['bold']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		expect(field).toHaveAttribute('contenteditable', 'false')

		expect(field).toHaveAttribute('tabindex', '0')

		expect(field).toHaveAttribute('aria-readonly', 'true')

		const bold = screen.getByRole('button', { name: 'Bold' })

		expect(bold).toHaveAttribute('aria-disabled', 'true')

		// The caret starts in the bold text.
		expect(bold).toBeUnpressed()
	})

	it('has no tab stop while disabled, also when it is read-only', async () => {
		renderUI(<Wysiwyg aria-label="Guide" defaultValue="Text" disabled readOnly />)

		const field = await loadEditor()

		expect(field).toHaveAttribute('aria-disabled', 'true')

		expect(field).not.toHaveAttribute('tabindex')
	})

	it.for([
		['disabled', { disabled: true }],
		['read-only', { readOnly: true }],
	] as const)(
		'makes the toolbar inert while %s, so it has no Tab stop and no tooltip',
		([, lock]) => {
			renderUI(
				<Wysiwyg aria-label="Guide" defaultValue="Text" {...lock}>
					<WysiwygToolbar />
				</Wysiwyg>,
			)

			expect(screen.getByRole('toolbar', { name: 'Formatting', hidden: true })).toHaveAttribute(
				'inert',
			)
		},
	)

	it('puts a separated toolbar above the frame, out of it', () => {
		const { container } = renderUI(
			<Wysiwyg aria-label="Notes" separated>
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		const frame = getSlot(container, 'control-frame')

		const toolbar = screen.getByRole('toolbar', { name: 'Formatting' })

		expect(frame).not.toContainElement(toolbar)

		expect(frame).toContainElement(screen.getByRole('textbox'))

		// The row of the toolbar is the first child of the root.
		expect(getSlot(container, 'wysiwyg-root').firstElementChild).toContainElement(toolbar)
	})

	it.each([false, true])(
		'keeps the focus on a press in the row above the field, except on a text control (separated: %s)',
		(separated) => {
			const { container } = renderUI(
				<Wysiwyg aria-label="Notes" separated={separated}>
					<WysiwygToolbar actions={['bold', 'quote']} />
					<p>
						<button type="button">Insert</button>
						Words
						<input aria-label="Find" />
						<span data-testid="stop" tabIndex={-1} />
					</p>
					{createPortal(<p>Portal</p>, document.body)}
				</Wysiwyg>,
			)

			// `fireEvent` gives false when a handler cancels the default, which moves the focus.
			const moves = (element: Element) => fireEvent.mouseDown(element)

			expect(moves(getSlot(container, 'wysiwyg-toolbar'))).toBe(false)

			expect(moves(screen.getByRole('separator'))).toBe(false)

			expect(moves(screen.getByRole('button', { name: 'Bold' }))).toBe(false)

			expect(moves(screen.getByRole('button', { name: 'Insert' }))).toBe(false)

			expect(moves(screen.getByText('Words'))).toBe(false)

			expect(moves(screen.getByRole('textbox', { name: 'Find' }))).toBe(true)

			expect(moves(screen.getByTestId('stop'))).toBe(true)

			// React sends the press of a portal through the row, but it is not in the row.
			expect(moves(screen.getByText('Portal'))).toBe(true)
		},
	)

	it.each(['', true])('lays out an empty slot of %j as no slot', (empty) => {
		const { container, unmount } = renderUI(<Wysiwyg aria-label="Notes" />)

		const bare = getSlot(container, 'control-frame').className

		unmount()

		const view = renderUI(
			<Wysiwyg aria-label="Notes" actions={empty}>
				{empty}
			</Wysiwyg>,
		)

		expect(bySlot(view.container, 'wysiwyg-actions')).not.toBeInTheDocument()

		// The frame opens no row for the toolbar or the actions.
		expect(getSlot(view.container, 'control-frame').className).toBe(bare)
	})

	it('keeps the editor when `separated` changes', async () => {
		const { rerender } = renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await loadEditor()

		rerender(
			<Wysiwyg aria-label="Notes" defaultValue="Text" separated>
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		expect(screen.getByRole('textbox')).toHaveTextContent('Text')

		rerender(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		expect(screen.getByRole('textbox')).toHaveTextContent('Text')
	})

	it('dims the frame of a disabled field and drops its tab stop', () => {
		const { container } = renderUI(<Wysiwyg aria-label="Guide" disabled />)

		expect(getSlot(container, 'control-frame')).toHaveAttribute('data-disabled')

		const field = screen.getByRole('textbox')

		expect(field).toHaveAttribute('aria-disabled', 'true')

		expect(field).not.toHaveAttribute('tabindex')
	})

	it('renders the frame as a div, because the field holds blocks', () => {
		const { container } = renderUI(<Wysiwyg aria-label="Notes" />)

		expect(getSlot(container, 'control-frame').tagName).toBe('DIV')
	})

	it('reports each change of an uncontrolled field to a controlled parent', async () => {
		function Parent() {
			const [value, setValue] = useState('Draft')

			return (
				<>
					<Wysiwyg aria-label="Notes" value={value} onValueChange={setValue} />
					<button type="button" onClick={() => setValue('')}>
						Clear
					</button>
				</>
			)
		}

		renderUI(<Parent />)

		const field = await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Clear' }))

		expect(field).toHaveTextContent('')

		expect(field).toHaveAttribute('data-empty')
	})

	it('reports the block of the caret while the field has the focus', async () => {
		const onSelectionChange = vi.fn()

		renderUI(
			<>
				<Wysiwyg
					aria-label="Notes"
					defaultValue="Ask **@Sa**"
					onSelectionChange={onSelectionChange}
				/>
				<button type="button">Out</button>
			</>,
		)

		const field = await loadEditor()

		act(() => field.focus())

		await waitFor(() =>
			expect(onSelectionChange).toHaveBeenLastCalledWith({
				text: 'Ask @Sa',
				caret: 0,
				leading: true,
				ranges: [],
			}),
		)

		act(() => screen.getByRole('button', { name: 'Out' }).focus())

		expect(onSelectionChange).toHaveBeenLastCalledWith(null)
	})

	it('reports no block while the field is read-only', async () => {
		const onSelectionChange = vi.fn()

		const { rerender } = renderUI(
			<Wysiwyg
				aria-label="Notes"
				defaultValue="Ask"
				readOnly
				onSelectionChange={onSelectionChange}
			/>,
		)

		const field = await loadEditor()

		act(() => field.focus())

		expect(onSelectionChange).not.toHaveBeenCalled()

		// The same focus reports the block once the field takes edits, so the
		// check above did not pass only because no report came yet.
		rerender(
			<Wysiwyg aria-label="Notes" defaultValue="Ask" onSelectionChange={onSelectionChange} />,
		)

		await waitFor(() =>
			expect(onSelectionChange).toHaveBeenLastCalledWith({
				text: 'Ask',
				caret: 0,
				leading: true,
				ranges: [],
			}),
		)
	})

	it('passes the attributes of a completion to the field', () => {
		renderUI(
			<Wysiwyg
				aria-label="Notes"
				aria-autocomplete="list"
				aria-haspopup="listbox"
				aria-controls="sources"
			/>,
		)

		const field = screen.getByRole('textbox')

		expect(field).toHaveAttribute('aria-autocomplete', 'list')

		expect(field).toHaveAttribute('aria-haspopup', 'listbox')

		expect(field).toHaveAttribute('aria-controls', 'sources')
	})

	it('renders the bare field under HeadlessProvider', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<Wysiwyg aria-label="Notes" />
			</HeadlessProvider>,
		)

		expect(container.querySelector('[data-slot="control-frame"]')).toBeNull()

		expect(screen.getByRole('textbox')).toBeInTheDocument()
	})
})

describe('Wysiwyg ranges', () => {
	type Report = [string, MarkdownRange[]]

	/** A controlled field of `Ask Sales` with no range, which records each report and gives it back. */
	function renderRanged(initial: MarkdownRange[] = []) {
		const handle = createRef<WysiwygHandle>()

		const reports: Report[] = []

		function Parent() {
			const [state, setState] = useState({ value: 'Ask Sales', ranges: initial })

			return (
				<Wysiwyg
					ref={handle}
					aria-label="Notes"
					value={state.value}
					ranges={state.ranges}
					onValueChange={(value, ranges) => {
						reports.push([value, ranges])

						setState({ value, ranges })
					}}
				/>
			)
		}

		renderUI(<Parent />)

		return { handle, reports }
	}

	const sales = { id: 'c1', start: 4, end: 9, quote: 'Sales' }

	const marked = (field: HTMLElement) =>
		field.querySelector('[data-slot="wysiwyg-range"]')?.textContent ?? null

	it('reports an edit that marks text of the value, and keeps the range', async () => {
		const { handle, reports } = renderRanged()

		const field = await loadEditor()

		act(() => handle.current?.replace(4, 9, 'Sales', sales))

		expect(reports).toEqual([['Ask Sales', [sales]]])

		expect(marked(field)).toBe('Sales')
	})

	it('reports an edit that keeps the text and takes a range out', async () => {
		const { handle, reports } = renderRanged([sales])

		const field = await loadEditor()

		expect(marked(field)).toBe('Sales')

		// The new text from the space before the range has no mark, so the text of the range changes.
		act(() => handle.current?.replace(3, 5, ' S'))

		expect(reports).toEqual([['Ask Sales', []]])

		expect(marked(field)).toBeNull()
	})

	it('gives a reset no range that overlaps a range that it keeps', async () => {
		const handle = createRef<WysiwygHandle>()

		const reports: Report[] = []

		const other = { ...sales, id: 'c2' }

		function Reset() {
			const [ranges, setRanges] = useState<MarkdownRange[]>([sales])

			return (
				<form>
					<Wysiwyg
						ref={handle}
						aria-label="Notes"
						defaultValue="Ask Sales"
						ranges={ranges}
						onValueChange={(value, kept) => {
							reports.push([value, kept])

							setRanges(kept)
						}}
					/>
					<button type="button" onClick={() => setRanges([other])}>
						Cite
					</button>
				</form>
			)
		}

		renderUI(<Reset />)

		const field = await loadEditor()

		act(() => handle.current?.replace(9, 9, '!'))

		// The parent gives the same text another range.
		fireEvent.click(screen.getByRole('button', { name: 'Cite' }))

		act(() => field.closest('form')?.reset())

		// The range of the parent wins over the range of the default value at the same text.
		await waitFor(() => expect(reports.at(-1)).toEqual(['Ask Sales', [other]]))
	})

	it('reports no edit that keeps the text and the ranges', async () => {
		const { handle, reports } = renderRanged()

		await loadEditor()

		act(() => handle.current?.replace(0, 1, 'A'))

		expect(reports).toEqual([])
	})
})

describe('WysiwygToolbar', () => {
	it('names the toolbar and points it at the field', () => {
		renderUI(
			<Wysiwyg aria-label="Notes">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		const toolbar = screen.getByRole('toolbar', { name: 'Formatting' })

		expect(toolbar).toControl(screen.getByRole('textbox'))
	})

	it('shows the actions in the order given, with a separator between groups', () => {
		renderUI(
			<Wysiwyg aria-label="Notes">
				<WysiwygToolbar actions={['italic', 'bold', 'quote']} />
			</Wysiwyg>,
		)

		const toolbar = screen.getByRole('toolbar')

		// More is inert while each action is on the row.
		expect(
			within(toolbar)
				.getAllByRole('button')
				.filter((button) => !button.closest('[inert]'))
				.map((button) => button.ariaLabel),
		).toEqual(['Italic', 'Bold', 'Quote'])

		expect(
			within(toolbar)
				.getAllByRole('group')
				.map((group) => group.ariaLabel),
		).toEqual(['Text', 'References'])

		expect(within(toolbar).getAllByRole('separator')).toHaveLength(1)
	})

	it('disables each action that the selection cannot take', async () => {
		const { rerender } = renderUI(
			<Wysiwyg key="item" aria-label="Notes" defaultValue="- item">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await loadEditor()

		const disabled = () =>
			screen
				.getAllByRole('button')
				.filter((button) => !button.closest('[inert]'))
				.filter((button) => button.getAttribute('aria-disabled') === 'true')
				.map((button) => button.ariaLabel)

		// The first block of a list item must be a paragraph.
		await waitFor(() =>
			expect(disabled()).toEqual(['Heading 1', 'Heading 2', 'Heading 3', 'Code block']),
		)

		rerender(
			<Wysiwyg key="code" aria-label="Notes" defaultValue={'```\ncode\n```'}>
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		await loadEditor()

		// A code block holds text with no marks or links, and a list item cannot
		// start with it.
		await waitFor(() =>
			expect(disabled()).toEqual([
				'Bold',
				'Italic',
				'Strikethrough',
				'Bulleted list',
				'Numbered list',
				'Link',
				'Code',
			]),
		)
	})

	it('shows the text, headings, lists, references, and code groups by default', () => {
		renderUI(
			<Wysiwyg aria-label="Notes">
				<WysiwygToolbar />
			</Wysiwyg>,
		)

		const groups = within(screen.getByRole('toolbar', { name: 'Formatting' })).getAllByRole('group')

		expect(
			groups.map((group) => [
				group.ariaLabel,
				within(group)
					.getAllByRole('button')
					.map((button) => button.ariaLabel),
			]),
		).toEqual([
			['Text', ['Bold', 'Italic', 'Strikethrough']],
			['Headings', ['Heading 1', 'Heading 2', 'Heading 3']],
			['Lists', ['Bulleted list', 'Numbered list']],
			['References', ['Link', 'Quote']],
			['Code', ['Code', 'Code block']],
		])
	})

	it('shows the pressed state of each action at the selection', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="**Bold**">
				<WysiwygToolbar actions={['bold', 'italic']} />
			</Wysiwyg>,
		)

		const bold = screen.getByRole('button', { name: 'Bold' })

		expect(bold).toHaveAttribute('aria-keyshortcuts')

		await loadEditor()

		// The caret starts in the bold text, so the button stays on.
		await waitFor(() => expect(bold).toBePressed())

		expect(screen.getByRole('button', { name: 'Italic' })).toBeUnpressed()
	})

	it('opens no link dialog from its key in a code block, which takes no link', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue={'```\ncode\n```'}>
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		const linkKey = () => fireEvent.keyDown(field, { key: 'k', code: 'KeyK', ctrlKey: true })

		// The browser keeps the key.
		expect(linkKey()).toBe(true)

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('opens the link dialog from the link button', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		await loadEditor()

		const link = screen.getByRole('button', { name: 'Link' })

		expect(link).toHaveAttribute('aria-haspopup', 'dialog')

		expect(link).not.toHaveAttribute('aria-pressed')

		fireEvent.click(link)

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		// The caret selects no text, so the text field takes the focus.
		await waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'Text' })).toHaveFocus())

		expect(within(dialog).getByRole('textbox', { name: 'URL' })).toHaveValue('')
	})

	it.each([
		['example.com', 'https://example.com'],
		['example.com:8080/a', 'https://example.com:8080/a'],
		['\u00a0example.com ', 'https://example.com'],
		['localhost:3000', 'https://localhost:3000'],
		['localhost:3000/a', 'https://localhost:3000/a'],
		['tel:911', 'tel:911'],
		['http://example.com', 'http://example.com'],
		['mailto:a@example.com', 'mailto:a@example.com'],
		['a@example.com', 'mailto:a@example.com'],
		['/docs', '/docs'],
		['#notes', '#notes'],
	])('links the URL %s as %s from the link dialog', async (url, href) => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'URL' }), {
			target: { value: url },
		})

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(field.querySelector('a')).toHaveAttribute('href', href))
	})

	it('gives the focus to the field after Apply with no URL, when a key on the button opened the link dialog', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		const link = screen.getByRole('button', { name: 'Link' })

		act(() => link.focus())

		fireEvent.click(link)

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Link' })).toBeNull())

		expect(field).toHaveFocus()
	})

	it('keeps the scheme of a URL with only digits after it', async () => {
		const onValueChange = vi.fn()

		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="Text" onValueChange={onValueChange}>
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'URL' }), {
			target: { value: 'sms:12345' },
		})

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() =>
			expect(onValueChange).toHaveBeenLastCalledWith(expect.stringContaining('](sms:12345)'), []),
		)
	})

	it('keeps the relative URL of a link that the link dialog does not change', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="[guide](guide.md)">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		expect(within(dialog).getByRole('textbox', { name: 'URL' })).toHaveValue('guide.md')

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'Text' }), {
			target: { value: 'the guide' },
		})

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(field).toHaveTextContent('the guide'))

		expect(field.querySelector('a')).toHaveAttribute('href', 'guide.md')
	})

	it('removes the link when the link dialog applies an empty URL', async () => {
		renderUI(
			<Wysiwyg aria-label="Notes" defaultValue="[guide](https://a.dev)">
				<WysiwygToolbar actions={['link']} />
			</Wysiwyg>,
		)

		const field = await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'URL' }), {
			target: { value: '' },
		})

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(field.querySelector('a')).toBeNull())

		expect(field).toHaveTextContent('guide')
	})

	// The link dialog is a portal. It is in the field, but not in the DOM of the
	// field.
	it('does not touch the field when the focus moves into its link dialog', async () => {
		const { container } = renderUI(
			<PortalContext value={createFixedStore(document.body)}>
				<Form defaultValues={{ notes: 'Text' }}>
					<Wysiwyg aria-label="Notes" name="notes">
						<WysiwygToolbar actions={['link']} />
					</Wysiwyg>
					<FieldProbe name="notes" />
				</Form>
			</PortalContext>,
		)

		await loadEditor()

		const probe = getSlot(container, 'field-probe')

		const link = screen.getByRole('button', { name: 'Link' })

		act(() => link.focus())

		fireEvent.click(link)

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		await waitFor(() => expect(within(dialog).getByRole('textbox', { name: 'Text' })).toHaveFocus())

		expect(container.contains(dialog)).toBe(false)

		expect(probe).not.toHaveAttribute('data-touched', 'true')
	})

	// The link dialog is in the React context of the form, but its inputs are not
	// fields of the form.
	it('edits a link in a Form as it does outside one', async () => {
		renderUI(
			<PortalContext value={createFixedStore(document.body)}>
				<Form defaultValues={{ notes: '[the guide](https://a.test)' }}>
					<Wysiwyg aria-label="Notes" name="notes">
						<WysiwygToolbar actions={['link']} />
					</Wysiwyg>
				</Form>
			</PortalContext>,
		)

		const field = await loadEditor()

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		const url = within(dialog).getByRole('textbox', { name: 'URL' })

		expect(within(dialog).getByRole('textbox', { name: 'Text' })).toHaveValue('the guide')

		expect(url).toHaveValue('https://a.test')

		fireEvent.change(url, { target: { value: 'https://b.test' } })

		fireEvent.click(within(dialog).getByRole('button', { name: 'Apply' }))

		await waitFor(() => expect(field.querySelector('a')).toHaveAttribute('href', 'https://b.test'))

		expect(field).toHaveTextContent('the guide')
	})

	it('writes no value of the link dialog into the Form', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<PortalContext value={createFixedStore(document.body)}>
				<Form defaultValues={{ text: 'Title', notes: 'Body' }} onSubmit={onSubmit}>
					<Input aria-label="Title" name="text" />
					<Field name="notes">
						<Label>Notes</Label>
						<Wysiwyg>
							<WysiwygToolbar actions={['link']} />
						</Wysiwyg>
					</Field>
				</Form>
			</PortalContext>,
		)

		const notes = () => screen.getByRole('textbox', { name: 'Notes' })

		fireEvent.focus(notes())

		await waitFor(() => expect(notes()).toHaveClass('ProseMirror'))

		fireEvent.click(screen.getByRole('button', { name: 'Link' }))

		const dialog = await screen.findByRole('dialog', { name: 'Link' })

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'Text' }), {
			target: { value: 'my link' },
		})

		fireEvent.change(within(dialog).getByRole('textbox', { name: 'URL' }), {
			target: { value: 'left.test' },
		})

		fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

		await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Link' })).toBeNull())

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(onSubmit.mock.calls[0]?.[0]).toEqual({ text: 'Title', notes: 'Body' })
	})

	it('fires onBlur when the focus leaves the field and its toolbar', async () => {
		const onBlur = vi.fn()

		renderUI(
			<>
				<Wysiwyg aria-label="Notes" defaultValue="Text" onBlur={onBlur}>
					<WysiwygToolbar actions={['bold']} />
				</Wysiwyg>
				<Button>After</Button>
			</>,
		)

		const field = await loadEditor()

		act(() => field.focus())

		act(() => screen.getByRole('button', { name: 'Bold' }).focus())

		expect(onBlur).not.toHaveBeenCalled()

		act(() => screen.getByRole('button', { name: 'After' }).focus())

		expect(onBlur).toHaveBeenCalledOnce()
	})

	describe('the heading levels', () => {
		/** Renders a field with Bold and the heading levels, loads the editor, and gives the parts. */
		async function renderLevels(defaultValue: string) {
			const onValueChange = vi.fn()

			renderUI(
				<Wysiwyg aria-label="Notes" defaultValue={defaultValue} onValueChange={onValueChange}>
					<WysiwygToolbar actions={['bold', 'heading1', 'heading2', 'heading3']} />
				</Wysiwyg>,
			)

			const field = await loadEditor()

			const level = (name: string) => screen.getByRole('button', { name })

			return { field, onValueChange, level }
		}

		it('toggles a level as Bold toggles its mark, and shows the level that is on', async () => {
			const { onValueChange, level } = await renderLevels('Title')

			const h1 = level('Heading 1')

			const h2 = level('Heading 2')

			expect(h2).toBeUnpressed()

			expect(h2).toHaveAttribute('aria-keyshortcuts', 'Control+Alt+2')

			fireEvent.click(h2)

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('## Title', []))

			expect(h2).toBePressed()

			expect(h1).toBeUnpressed()

			// Another level replaces the level.
			fireEvent.click(h1)

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('# Title', []))

			expect(h1).toBePressed()

			expect(h2).toBeUnpressed()

			// A press on the level that is on makes text again.
			fireEvent.click(h1)

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('Title', []))

			expect(h1).toBeUnpressed()
		})

		it('shows the level of the markup before the editor loads', () => {
			renderUI(
				<Wysiwyg aria-label="Notes" defaultValue="## Title">
					<WysiwygToolbar actions={['heading1', 'heading2']} />
				</Wysiwyg>,
			)

			// No selection is in the markup, so the first block gives the level.
			expect(screen.getByRole('button', { name: 'Heading 2' })).toBePressed()

			expect(screen.getByRole('button', { name: 'Heading 1' })).toBeUnpressed()
		})

		it('disables a level that the block cannot take', async () => {
			const { level } = await renderLevels('- item')

			// The first block of a list item must be a paragraph.
			expect(level('Heading 1')).toHaveAttribute('aria-disabled', 'true')

			expect(level('Bold')).not.toHaveAttribute('aria-disabled')
		})

		it('toggles a level from its key, and makes text from $mod+Alt+0', async () => {
			const onValueChange = vi.fn()

			renderUI(<Wysiwyg aria-label="Notes" defaultValue="Title" onValueChange={onValueChange} />)

			const field = await loadEditor()

			const levelKey = (key: string) =>
				fireEvent.keyDown(field, {
					key,
					code: `Digit${key}`,
					keyCode: 48 + Number(key),
					ctrlKey: true,
					altKey: true,
				})

			levelKey('1')

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('# Title', []))

			levelKey('1')

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('Title', []))

			levelKey('2')

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('## Title', []))

			levelKey('0')

			await waitFor(() => expect(onValueChange).toHaveBeenLastCalledWith('Title', []))
		})
	})

	it('wraps the groups onto more rows with no More button when collapse is false', () => {
		renderUI(
			<Wysiwyg aria-label="Notes">
				<WysiwygToolbar collapse={false} />
			</Wysiwyg>,
		)

		const toolbar = screen.getByRole('toolbar', { name: 'Formatting' })

		expect(within(toolbar).queryByRole('button', { name: 'More' })).toBeNull()

		expect(toolbar.querySelector('[inert]')).toBeNull()
	})

	it('keeps the value of its context across an edit, so the toolbar does not render again', async () => {
		const handle = createRef<WysiwygHandle>()

		const values = new Set<unknown>()

		// A part of the field, as a toolbar button is, that records each value of the context.
		function Part() {
			values.add(useWysiwyg())

			return null
		}

		renderUI(
			<Wysiwyg ref={handle} aria-label="Notes" defaultValue="Text">
				<Part />
			</Wysiwyg>,
		)

		await loadEditor()

		values.clear()

		act(() => handle.current?.replace(0, 0, 'New '))

		expect(screen.getByRole('textbox')).toHaveTextContent('New Text')

		expect(values.size).toBe(0)
	})
})

describe('WysiwygSkeleton', () => {
	it('holds the lines of the field', () => {
		const { container } = renderUI(<WysiwygSkeleton rows={4} />)

		expect(container.querySelector('[style*="4lh"]')).not.toBeNull()
	})
})
