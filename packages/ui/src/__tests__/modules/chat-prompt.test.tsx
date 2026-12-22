import { createRef, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Switch } from '../../components/switch'
import type { ChatCitation } from '../../modules/chat'
import { ChatPrompt, useChatDraft } from '../../modules/chat'
import {
	act,
	bySlot,
	fireEvent,
	getSlot,
	makeFileList,
	noop,
	present,
	renderUI,
	screen,
	setupUser,
} from '../helpers'

/** Two PDF attachments, which a chip shows by name. */
const FIRST = new File(['a'], 'first.pdf', { type: 'application/pdf' })

const SECOND = new File(['b'], 'second.pdf', { type: 'application/pdf' })

/** Focuses the prompt, then types `keys` into it as the user. */
async function pressInPrompt(container: HTMLElement, keys: string) {
	getSlot<HTMLTextAreaElement>(container, 'chat-prompt').focus()

	await setupUser().keyboard(keys)
}

describe('ChatPrompt', () => {
	it('renders a textarea marked with data-slot="chat-prompt"', () => {
		const { container } = renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		const el = bySlot(container, 'chat-prompt')

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe('TEXTAREA')
	})

	it('forwards ref to the underlying textarea', () => {
		const ref = createRef<HTMLTextAreaElement>()

		const { container } = renderUI(
			<ChatPrompt ref={ref} value="" onValueChange={noop} onSubmit={noop} />,
		)

		expect(ref.current).toBe(bySlot(container, 'chat-prompt'))
	})

	it('gives the composer a default accessible name', () => {
		renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		expect(screen.getByRole('textbox', { name: 'Message' })).toBeInTheDocument()
	})

	it('respects an explicit aria-label', () => {
		renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} aria-label="Reply" />)

		expect(screen.getByRole('textbox', { name: 'Reply' })).toBeInTheDocument()
	})

	it('uses aria-labelledby in place of the default name', () => {
		const { container } = renderUI(
			<>
				<span id="composer-label">Ask the assistant</span>
				<ChatPrompt
					value=""
					onValueChange={noop}
					onSubmit={noop}
					aria-labelledby="composer-label"
				/>
			</>,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		expect(el).toHaveAttribute('aria-labelledby', 'composer-label')

		expect(el).not.toHaveAttribute('aria-label')

		expect(screen.getByRole('textbox', { name: 'Ask the assistant' })).toBeInTheDocument()
	})

	it('fires onValueChange when the user types', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<ChatPrompt value="" onValueChange={onValueChange} onSubmit={noop} />,
		)

		const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		const user = setupUser()

		await user.type(el, 'a')

		expect(onValueChange).toHaveBeenLastCalledWith('a', [])
	})

	describe('citations', () => {
		const QUOTE = '@Late stops'

		const scope: ChatCitation = {
			id: 'c1',
			start: 0,
			end: QUOTE.length,
			quote: QUOTE,
			target: 'dataset',
			selector: { datasets: ['late'] },
		}

		/** A composer over a draft that starts as `@Late stops by day`, scoped to one dataset. */
		function Scoped({
			onCitations,
			before = '',
		}: {
			onCitations: (c: readonly ChatCitation[]) => void
			/** Text before the citation. */
			before?: string
		}) {
			const draft = useChatDraft()

			const [seeded, setSeeded] = useState(false)

			if (!seeded) {
				setSeeded(true)

				const at = before.length

				draft.setValue(`${before}${QUOTE} by day`, [
					{ ...scope, start: at, end: at + QUOTE.length },
				])
			}

			onCitations(draft.citations)

			return (
				<ChatPrompt
					value={draft.value}
					citations={draft.citations}
					onValueChange={draft.setValue}
					onSubmit={noop}
				/>
			)
		}

		it('keeps a citation when the user types after it', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, '!')

			expect(el.value).toBe(`${QUOTE} by day!`)

			expect(onCitations).toHaveBeenLastCalledWith([scope])
		})

		it('moves a citation when the user types before it', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, 'Show ', { initialSelectionStart: 0, initialSelectionEnd: 0 })

			expect(el.value).toBe(`Show ${QUOTE} by day`)

			expect(onCitations).toHaveBeenLastCalledWith([{ ...scope, start: 5, end: 5 + QUOTE.length }])
		})

		it('dissolves a citation when the user deletes into it', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			// The caret is before the last letter of the citation.
			await setupUser().type(el, '{Backspace}', {
				initialSelectionStart: QUOTE.length - 1,
				initialSelectionEnd: QUOTE.length - 1,
			})

			expect(el.value).toBe('@Late stos by day')

			expect(onCitations).toHaveBeenLastCalledWith([])
		})

		it('deletes one character on a Backspace at the end of a citation', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, '{Backspace}', {
				initialSelectionStart: QUOTE.length,
				initialSelectionEnd: QUOTE.length,
			})

			expect(el.value).toBe('@Late stop by day')

			expect(onCitations).toHaveBeenLastCalledWith([])
		})

		it('deletes a whole citation on a Delete at its start', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, '{Delete}', { initialSelectionStart: 0, initialSelectionEnd: 0 })

			// The space after the quote goes with it, so the draft keeps no leading space.
			expect(el.value).toBe('by day')

			expect(onCitations).toHaveBeenLastCalledWith([])
		})

		it('leaves one space between the words around a deleted citation', async () => {
			const onCitations = vi.fn()

			const { container } = renderUI(<Scoped onCitations={onCitations} before="Show " />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, '{Delete}', { initialSelectionStart: 5, initialSelectionEnd: 5 })

			expect(el.value).toBe('Show by day')

			expect(onCitations).toHaveBeenLastCalledWith([])
		})

		it('keeps the space after a deleted citation that a word is directly before', async () => {
			const { container } = renderUI(<Scoped onCitations={noop} before="Show" />)

			const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

			await setupUser().type(el, '{Delete}', { initialSelectionStart: 4, initialSelectionEnd: 4 })

			expect(el.value).toBe('Show by day')
		})

		it('makes no citation from a typed quote', async () => {
			const onValueChange = vi.fn()

			const { container } = renderUI(
				<ChatPrompt value="" onValueChange={onValueChange} onSubmit={noop} />,
			)

			await setupUser().type(getSlot<HTMLTextAreaElement>(container, 'chat-prompt'), '@')

			expect(onValueChange).toHaveBeenLastCalledWith('@', [])
		})
	})

	it.each([
		['plain', false],
		['formatted', true],
	])('names the Enter key of a phone keyboard Send in the %s field', (_, wysiwyg) => {
		renderUI(<ChatPrompt value="" onValueChange={() => {}} onSubmit={() => {}} wysiwyg={wysiwyg} />)

		expect(screen.getByRole('textbox')).toHaveAttribute('enterkeyhint', 'send')
	})

	it('submits on Enter when value is non-empty', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<ChatPrompt value="hello" onValueChange={noop} onSubmit={onSubmit} />,
		)

		await pressInPrompt(container, '{Enter}')

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('does not submit on Shift+Enter', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<ChatPrompt value="hello" onValueChange={noop} onSubmit={onSubmit} />,
		)

		await pressInPrompt(container, '{Shift>}{Enter}{/Shift}')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('does not submit on Enter when value is blank', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<ChatPrompt value="   " onValueChange={noop} onSubmit={onSubmit} />,
		)

		await pressInPrompt(container, '{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('clicking send calls onSubmit', async () => {
		const onSubmit = vi.fn()

		renderUI(<ChatPrompt value="hello" onValueChange={noop} onSubmit={onSubmit} />)

		const send = screen.getByRole('button', { name: 'Send message' })

		const user = setupUser()

		await user.click(send)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('makes send aria-disabled, not disabled, when value is blank', async () => {
		const onSubmit = vi.fn()

		renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={onSubmit} />)

		const send = screen.getByRole('button', { name: 'Send message' })

		expect(send).toHaveAttribute('aria-disabled', 'true')

		expect(send).toBeEnabled()

		await setupUser().click(send)

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('sends an attachment with no text', async () => {
		const onSubmit = vi.fn()

		renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={onSubmit}
				attachments={{ value: [FIRST] }}
			/>,
		)

		const send = screen.getByRole('button', { name: 'Send message' })

		expect(send).not.toHaveAttribute('aria-disabled')

		await setupUser().click(send)

		expect(onSubmit).toHaveBeenCalledOnce()
	})

	it('makes send aria-disabled while disabled', () => {
		renderUI(<ChatPrompt value="hello" onValueChange={noop} onSubmit={noop} disabled />)

		expect(screen.getByRole('button', { name: 'Send message' })).toHaveAttribute(
			'aria-disabled',
			'true',
		)
	})

	// The stop and the send button are one node. When the stream ends with an
	// empty draft, the focused node turns into send and must stay enabled.
	it('keeps the focused stop button enabled when it turns into send', () => {
		const props = { value: '', onValueChange: noop, onSubmit: noop, onStop: noop }

		const { rerender } = renderUI(<ChatPrompt {...props} streaming />)

		const stop = screen.getByRole('button', { name: 'Stop generating' })

		stop.focus()

		rerender(<ChatPrompt {...props} streaming={false} />)

		const send = screen.getByRole('button', { name: 'Send message' })

		expect(send).toBe(stop)

		expect(send).toBeEnabled()

		expect(send).toHaveFocus()
	})

	it('swaps send for stop when streaming', () => {
		renderUI(
			<ChatPrompt value="hello" onValueChange={noop} onSubmit={noop} onStop={noop} streaming />,
		)

		expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Stop generating' })).toBeInTheDocument()
	})

	it('clicking stop while streaming calls onStop', async () => {
		const onStop = vi.fn()

		renderUI(
			<ChatPrompt value="hello" onValueChange={noop} onSubmit={noop} onStop={onStop} streaming />,
		)

		const stop = screen.getByRole('button', { name: 'Stop generating' })

		const user = setupUser()

		await user.click(stop)

		expect(onStop).toHaveBeenCalledOnce()
	})

	it('Enter while streaming neither stops nor submits, and keeps the draft', async () => {
		const onSubmit = vi.fn()

		const onStop = vi.fn()

		const { container } = renderUI(
			<ChatPrompt
				value="hello"
				onValueChange={noop}
				onSubmit={onSubmit}
				onStop={onStop}
				streaming
			/>,
		)

		await pressInPrompt(container, '{Enter}')

		expect(onSubmit).not.toHaveBeenCalled()

		expect(onStop).not.toHaveBeenCalled()
	})

	it('renders actions before the send button', () => {
		renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				actions={<button type="button">Attach</button>}
			/>,
		)

		const attach = screen.getByRole('button', { name: 'Attach' })

		const send = screen.getByRole('button', { name: 'Send message' })

		expect(attach.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})

	it('omits the attachment button when attachments.onAttach is not provided', () => {
		const { container } = renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		expect(screen.queryByRole('button', { name: 'Add attachment' })).not.toBeInTheDocument()

		expect(container.querySelector('input[type="file"]')).not.toBeInTheDocument()
	})

	it('clicking the attachment button opens the file picker', async () => {
		const { container } = renderUI(
			<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ onAttach: noop }} />,
		)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="file"]'),
			'input[type="file"]',
		)

		const openPicker = vi.spyOn(input, 'click')

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Add attachment' }))

		expect(openPicker).toHaveBeenCalledOnce()
	})

	it('exposes one "Add attachment" control: the button, not the hidden file input', () => {
		const { container } = renderUI(
			<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ onAttach: noop }} />,
		)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="file"]'),
			'input[type="file"]',
		)

		// An `sr-only` input with the same name read as a second control in browse mode.
		expect(input).not.toBeVisible()

		expect(input).not.toHaveAttribute('aria-label')

		expect(screen.getAllByLabelText('Add attachment')).toHaveLength(1)
	})

	it('passes picked files to onAttach and clears the input for re-selection', () => {
		const onAttach = vi.fn()

		const { container } = renderUI(
			<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ onAttach }} />,
		)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="file"]'),
			'input[type="file"]',
		)

		const file = new File(['x'], 'loads.csv', { type: 'text/csv' })

		fireEvent.change(input, { target: { files: makeFileList([file]) } })

		expect(onAttach).toHaveBeenCalledWith([file])

		expect(input.value).toBe('')
	})

	it('forwards accept to the attachment file input', () => {
		const { container } = renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				attachments={{
					accept: '.pdf,.csv',
					onAttach: noop,
				}}
			/>,
		)

		expect(container.querySelector('input[type="file"]')).toHaveAttribute('accept', '.pdf,.csv')
	})

	it('gives the textarea an inherent id via the built-in Control', () => {
		const { container } = renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		const el = getSlot<HTMLTextAreaElement>(container, 'chat-prompt')

		expect(el.id).toBeTruthy()
	})

	it('renders a chip per attachment', () => {
		renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				attachments={{ value: [FIRST, SECOND] }}
			/>,
		)

		expect(screen.getByText('first.pdf')).toBeInTheDocument()

		expect(screen.getByText('second.pdf')).toBeInTheDocument()
	})

	it('renders the attachments as the items of a list', () => {
		const { container } = renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				attachments={{ value: [FIRST, SECOND] }}
			/>,
		)

		const list = getSlot(container, 'chat-prompt-attachments')

		expect(list).toHaveRole('list')

		const items = screen.getAllByRole('listitem')

		expect(items).toHaveLength(2)

		for (const item of items) expect(item.parentElement).toBe(list)
	})

	it('omits chip remove buttons when onRemove is not provided', () => {
		renderUI(
			<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ value: [FIRST] }} />,
		)

		expect(screen.queryByRole('button', { name: 'Remove first.pdf' })).not.toBeInTheDocument()
	})

	it('clicking a chip remove button calls onRemove with its index', async () => {
		const onRemove = vi.fn()

		renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				attachments={{
					value: [FIRST, SECOND],
					onRemove,
				}}
			/>,
		)

		const user = setupUser()

		await user.click(screen.getByRole('button', { name: 'Remove second.pdf' }))

		expect(onRemove).toHaveBeenCalledWith(1)
	})

	it.each(['Delete', 'Backspace'])(
		'%s on a chip remove button removes that attachment',
		async (key) => {
			const onRemove = vi.fn()

			renderUI(
				<ChatPrompt
					value=""
					onValueChange={noop}
					onSubmit={noop}
					attachments={{
						value: [FIRST, SECOND],
						onRemove,
					}}
				/>,
			)

			const button = screen.getByRole('button', { name: 'Remove second.pdf' })

			const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })

			button.dispatchEvent(event)

			expect(onRemove).toHaveBeenCalledExactlyOnceWith(1)

			expect(event.defaultPrevented).toBe(true)
		},
	)

	it('keys a chip per pick when the user picks the same file two times', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(noop)

		function Harness() {
			const [files, setFiles] = useState<File[]>([])

			return (
				<ChatPrompt
					value=""
					onValueChange={noop}
					onSubmit={noop}
					attachments={{
						value: files,
						onAttach: (picked) => setFiles((prev) => [...prev, ...picked]),
						onRemove: (index) => setFiles((prev) => prev.filter((_, i) => i !== index)),
					}}
				/>
			)
		}

		const { container } = renderUI(<Harness />)

		const input = present<HTMLInputElement>(
			container.querySelector('input[type="file"]'),
			'input[type="file"]',
		)

		// Each pick gives a new File with the same name, date, and size.
		const pick = () => new File(['x'], 'loads.csv', { type: 'text/csv', lastModified: 1 })

		fireEvent.change(input, { target: { files: makeFileList([pick()]) } })

		fireEvent.change(input, { target: { files: makeFileList([pick()]) } })

		expect(screen.getAllByRole('listitem')).toHaveLength(2)

		await setupUser().click(
			present(
				screen.getAllByRole('button', { name: 'Remove loads.csv' })[0],
				'the first remove button',
			),
		)

		expect(screen.getAllByRole('listitem')).toHaveLength(1)

		const duplicate = error.mock.calls.some((call) =>
			String(call[0]).includes('Encountered two children with the same key'),
		)

		expect(duplicate).toBe(false)
	})

	describe('paste and drop', () => {
		const PDF = new File(['x'], 'loads.pdf', { type: 'application/pdf' })

		const PNG = new File(['x'], 'map.png', { type: 'image/png' })

		/** The transfer of a drag or a drop of `files` from the desktop. */
		const transfer = (files: File[]) => ({ types: ['Files'], files: makeFileList(files) })

		const renderAttach = (onAttach?: (files: File[]) => void) =>
			renderUI(
				<ChatPrompt
					value=""
					onValueChange={noop}
					onSubmit={noop}
					attachments={{
						accept: '.pdf',
						onAttach,
					}}
				/>,
			)

		it('attaches the picked files that match accept', () => {
			const onAttach = vi.fn()

			const { container } = renderAttach(onAttach)

			const input = present<HTMLInputElement>(
				container.querySelector('input[type="file"]'),
				'input[type="file"]',
			)

			fireEvent.change(input, { target: { files: makeFileList([PDF, PNG]) } })

			expect(onAttach).toHaveBeenCalledExactlyOnceWith([PDF])
		})

		it('attaches the dropped files that match accept', () => {
			const onAttach = vi.fn()

			const { container } = renderAttach(onAttach)

			fireEvent.drop(getSlot(container, 'chat-prompt-drop'), { dataTransfer: transfer([PDF, PNG]) })

			expect(onAttach).toHaveBeenCalledExactlyOnceWith([PDF])
		})

		it('attaches the pasted files that match accept, and keeps them out of the field', () => {
			const onAttach = vi.fn()

			renderAttach(onAttach)

			const field = screen.getByRole('textbox', { name: 'Message' })

			const pasted = fireEvent.paste(field, {
				clipboardData: { types: ['Files'], files: makeFileList([PDF, PNG]), getData: () => '' },
			})

			expect(onAttach).toHaveBeenCalledExactlyOnceWith([PDF])

			// `fireEvent` gives false when a handler prevented the default.
			expect(pasted).toBe(false)
		})

		// "Copy image" in Chromium gives the file and its `<img>` markup, with no plain text.
		it('attaches a copied web image, which holds markup and no plain text', () => {
			const onAttach = vi.fn()

			renderUI(
				<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ onAttach }} />,
			)

			const pasted = fireEvent.paste(screen.getByRole('textbox', { name: 'Message' }), {
				clipboardData: {
					types: ['text/html', 'Files'],
					files: makeFileList([PNG]),
					getData: () => '<img src="map.png">',
				},
			})

			expect(onAttach).toHaveBeenCalledExactlyOnceWith([PNG])

			expect(pasted).toBe(false)
		})

		// The cells of a spreadsheet come as text and as a picture of the cells.
		it.each([
			['text alone', []],
			['text with a file', [PDF]],
		])('lets a paste of %s go on to the field', (_name, files) => {
			const onAttach = vi.fn()

			renderAttach(onAttach)

			const pasted = fireEvent.paste(screen.getByRole('textbox', { name: 'Message' }), {
				clipboardData: {
					types: ['text/plain', 'text/html', ...(files.length > 0 ? ['Files'] : [])],
					files: makeFileList(files),
					getData: () => 'late stops',
				},
			})

			expect(onAttach).not.toHaveBeenCalled()

			expect(pasted).toBe(true)
		})

		it('marks the drop target while files are dragged over it', () => {
			const { container } = renderAttach(vi.fn())

			const drop = getSlot(container, 'chat-prompt-drop')

			fireEvent.dragEnter(drop, { dataTransfer: transfer([PDF]) })

			expect(drop).toHaveAttribute('data-drag-over')

			fireEvent.dragLeave(drop, { dataTransfer: transfer([PDF]) })

			expect(drop).not.toHaveAttribute('data-drag-over')
		})

		it('keeps the gap of the attachment row under the field', () => {
			const { container } = renderUI(
				<ChatPrompt value="" onValueChange={noop} onSubmit={noop} attachments={{ value: [PDF] }} />,
			)

			// The gap rule of the Control reaches the row only when the frame of the
			// field and the row are children of the Control.
			const row = getSlot(container, 'chat-prompt-attachments')

			expect(row.parentElement).toHaveAttribute('data-slot', 'control')

			expect(row.previousElementSibling).toHaveAttribute('data-slot', 'control-frame')
		})

		it('takes no file without onAttach', () => {
			const { container } = renderAttach()

			const drop = getSlot(container, 'chat-prompt-drop')

			fireEvent.dragEnter(drop, { dataTransfer: transfer([PDF]) })

			expect(drop).not.toHaveAttribute('data-drag-over')

			const pasted = fireEvent.paste(screen.getByRole('textbox', { name: 'Message' }), {
				clipboardData: { types: ['Files'], files: makeFileList([PDF]), getData: () => '' },
			})

			expect(pasted).toBe(true)
		})
	})

	it('returns focus to the textarea after a chip removal (WCAG 2.4.3)', async () => {
		function Harness() {
			const [files, setFiles] = useState([FIRST, SECOND])

			return (
				<ChatPrompt
					value=""
					onValueChange={noop}
					onSubmit={noop}
					attachments={{
						value: files,
						onRemove: (index) => setFiles((prev) => prev.filter((_, i) => i !== index)),
					}}
				/>
			)
		}

		renderUI(<Harness />)

		const user = setupUser()

		act(() => screen.getByRole('button', { name: 'Remove second.pdf' }).focus())

		await user.keyboard('{Enter}')

		expect(screen.queryByRole('button', { name: 'Remove second.pdf' })).not.toBeInTheDocument()

		expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus()
	})
})

describe('ChatPrompt toolbar', () => {
	/** A prompt with an edit status in its toolbar while `editing`, as an app composes it. */
	function EditingPrompt({ onCancel }: { onCancel: () => void }) {
		const [editing, setEditing] = useState(true)

		const cancel = () => {
			setEditing(false)

			onCancel()
		}

		return (
			<ChatPrompt
				value="Draft"
				onValueChange={noop}
				onSubmit={noop}
				onEscape={editing ? cancel : undefined}
				aria-describedby={editing ? 'status' : undefined}
				toolbar={
					editing && (
						<>
							<span id="status">Editing</span>
							<button type="button" onClick={cancel}>
								Cancel
							</button>
						</>
					)
				}
			/>
		)
	}

	it('renders the toolbar above the field', () => {
		const { container } = renderUI(<EditingPrompt onCancel={noop} />)

		const row = getSlot(container, 'chat-prompt-toolbar')

		expect(row).toHaveTextContent('Editing')

		expect(row.compareDocumentPosition(getSlot(container, 'chat-prompt'))).toBe(
			Node.DOCUMENT_POSITION_FOLLOWING,
		)
	})

	it('renders no row with no toolbar', () => {
		const { container } = renderUI(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		expect(bySlot(container, 'chat-prompt-toolbar')).toBeNull()
	})

	it('gives a form control in the toolbar an id of its own', () => {
		renderUI(
			<ChatPrompt
				value=""
				onValueChange={noop}
				onSubmit={noop}
				toolbar={<Switch aria-label="Search the web" />}
			/>,
		)

		const field = screen.getByRole('textbox', { name: 'Message' })

		const control = screen.getByRole('switch', { name: 'Search the web' })

		expect(control.id).not.toBe(field.id)
	})

	it('gives aria-describedby to the textarea', () => {
		renderUI(<EditingPrompt onCancel={noop} />)

		expect(screen.getByRole('textbox', { name: 'Message' })).toHaveAccessibleDescription('Editing')
	})

	it('gives the focus to the textarea when the toolbar unmounts with the focus in it', async () => {
		const onCancel = vi.fn()

		const { container } = renderUI(<EditingPrompt onCancel={onCancel} />)

		await setupUser().click(screen.getByRole('button', { name: 'Cancel' }))

		expect(onCancel).toHaveBeenCalledTimes(1)

		expect(bySlot(container, 'chat-prompt-toolbar')).toBeNull()

		expect(getSlot(container, 'chat-prompt')).toHaveFocus()
	})

	it('gives the focus to the textarea when other content replaces the focused content', async () => {
		function Streaming() {
			const [editing, setEditing] = useState(true)

			return (
				<ChatPrompt
					value="Draft"
					onValueChange={noop}
					onSubmit={noop}
					toolbar={
						editing ? (
							<button type="button" onClick={() => setEditing(false)}>
								Cancel
							</button>
						) : (
							<span>Writing a reply</span>
						)
					}
				/>
			)
		}

		const { container } = renderUI(<Streaming />)

		await setupUser().click(screen.getByRole('button', { name: 'Cancel' }))

		expect(getSlot(container, 'chat-prompt-toolbar')).toHaveTextContent('Writing a reply')

		expect(getSlot(container, 'chat-prompt')).toHaveFocus()
	})

	it('leaves the focus where it is when the toolbar unmounts without it', () => {
		const outside = document.createElement('button')

		document.body.append(outside)

		const { rerender } = renderUI(
			<ChatPrompt value="" onValueChange={noop} onSubmit={noop} toolbar="Writing a reply" />,
		)

		outside.focus()

		rerender(<ChatPrompt value="" onValueChange={noop} onSubmit={noop} />)

		expect(outside).toHaveFocus()

		outside.remove()
	})

	it('calls onEscape on Escape in the textarea, and consumes the key', () => {
		const onCancel = vi.fn()

		const { container } = renderUI(<EditingPrompt onCancel={onCancel} />)

		const notPrevented = fireEvent.keyDown(getSlot(container, 'chat-prompt'), { key: 'Escape' })

		expect(onCancel).toHaveBeenCalledTimes(1)

		// `fireEvent` returns false when a listener prevented the default.
		expect(notPrevented).toBe(false)
	})

	it('leaves Escape alone with no onEscape', () => {
		const { container } = renderUI(
			<ChatPrompt value="Draft" onValueChange={noop} onSubmit={noop} />,
		)

		const notPrevented = fireEvent.keyDown(getSlot(container, 'chat-prompt'), { key: 'Escape' })

		expect(notPrevented).toBe(true)
	})
})
