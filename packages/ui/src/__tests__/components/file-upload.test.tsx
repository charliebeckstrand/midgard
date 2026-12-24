import type { ReactElement, ReactNode } from 'react'
import { cloneElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Control } from '../../components/control'
import { Description, Field, Label, Message } from '../../components/fieldset'
import { FileUploadButton, FileUploadDrop, FileUploadInput } from '../../components/file-upload'
import { Form } from '../../modules/form'
import { ControlScope } from '../../primitives/control/context'
import { HeadlessProvider } from '../../providers/headless'
import {
	act,
	expectAnnouncement,
	fireEvent,
	getSlot,
	makeFileList,
	present,
	renderUI,
	screen,
	waitFor,
} from '../helpers'

/** The hidden native file input. */
function fileInput(container: HTMLElement) {
	return present<HTMLInputElement>(
		container.querySelector('input[type="file"]'),
		'input[type="file"]',
	)
}

/** The display button of `FileUploadInput`. */
function display(container: HTMLElement) {
	return getSlot<HTMLButtonElement>(container, 'file-upload-field')
}

/** The drop zone. */
function dropzone(container: HTMLElement) {
	return getSlot(container, 'file-upload')
}

/** Selects `files` through the hidden input, as the native picker does. */
function selectFiles(container: HTMLElement, files: File[]) {
	fireEvent.change(fileInput(container), { target: { files: makeFileList(files) } })
}

/** Drops `files` on the drop zone, as a drop of files from the desktop does. */
function dropFiles(container: HTMLElement, files: File[]) {
	fireEvent.drop(dropzone(container), {
		dataTransfer: { types: ['Files'], files: makeFileList(files) },
	})
}

/** Drags `files` into `zone`. The browser lists `'Files'` in the types of such a drag. */
function dragIn(zone: HTMLElement, files: File[] = []) {
	fireEvent.dragEnter(zone, { dataTransfer: { types: ['Files'], files: makeFileList(files) } })
}

/** A one-byte file, which most cases pick or drop. */
const resume = new File(['x'], 'resume.pdf')

/** A file of `size` bytes. */
function fileOfSize(name: string, size: number) {
	return new File(['x'.repeat(size)], name)
}

describe('FileUpload', () => {
	it('renders a visually hidden file input', () => {
		const { container } = renderUI(<FileUploadDrop>Upload</FileUploadDrop>)

		expect(fileInput(container).className).toContain('sr-only')
	})

	it('accepts the accept prop', () => {
		const { container } = renderUI(<FileUploadDrop accept="image/*">Upload</FileUploadDrop>)

		const input = fileInput(container)

		expect(input.accept).toBe('image/*')
	})
})

describe('FileUpload drop variant selection', () => {
	it('names the gesture of the primary pointer in the drop prompt', () => {
		renderUI(<FileUploadDrop />)

		// jsdom loads no Tailwind, so the classes stand in for the text that shows.
		// The browser suite reads the name that a fine pointer gets.
		expect(screen.getByText('Drop files here or click to browse')).toHaveClass(
			'pointer-coarse:hidden',
		)

		expect(screen.getByText('Drop files here or tap to browse')).toHaveClass(
			'hidden',
			'pointer-coarse:block',
		)
	})

	it('keeps the drop prompt to phrasing content inside the button', () => {
		const { container } = renderUI(<FileUploadDrop />)

		// A `<button>` takes phrasing content only, so the prompt is not a `<div>`.
		expect(dropzone(container).querySelector('div')).toBeNull()

		expect(screen.getByText('Drop files here or click to browse').tagName).toBe('SPAN')
	})

	it('replaces the prompt with the filename and a clear button once a file is selected', () => {
		const { container } = renderUI(<FileUploadDrop />)

		selectFiles(container, [resume])

		expect(screen.queryByText('Drop files here or click to browse')).not.toBeInTheDocument()

		expect(screen.getByText('resume.pdf')).toBeInTheDocument()

		expect(screen.getByRole('button', { name: 'Clear selected file' })).toBeInTheDocument()
	})

	it('keeps the dropzone operable so a different file can be picked after a selection', () => {
		const { container } = renderUI(<FileUploadDrop />)

		const input = fileInput(container)

		selectFiles(container, [resume])

		const click = vi.spyOn(input, 'click')

		fireEvent.click(screen.getByRole('button', { name: 'resume.pdf Select a different file' }))

		expect(click).toHaveBeenCalledTimes(1)
	})

	it('shows an "x files selected" summary for a multi-file selection', () => {
		const { container } = renderUI(<FileUploadDrop multiple />)

		selectFiles(container, [new File(['a'], 'a.png'), new File(['b'], 'b.png')])

		expect(screen.getByText('2 files selected')).toBeInTheDocument()
	})

	it('clears the selection and restores the drop prompt when the clear button is clicked', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(<FileUploadDrop onAccept={onAccept} />)

		selectFiles(container, [resume])

		fireEvent.click(screen.getByRole('button', { name: 'Clear selected file' }))

		expect(screen.getByText('Drop files here or click to browse')).toBeInTheDocument()

		expect(onAccept).toHaveBeenLastCalledWith([])
	})

	it('ignores the built-in selection display when custom children are provided', () => {
		const { container } = renderUI(<FileUploadDrop>Custom prompt</FileUploadDrop>)

		selectFiles(container, [resume])

		expect(screen.getByText('Custom prompt')).toBeInTheDocument()

		expect(screen.queryByText('resume.pdf')).not.toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Clear selected file' })).not.toBeInTheDocument()
	})
})

describe('FileUpload input variant', () => {
	it('renders the display as a button that shows the configured placeholder', () => {
		const { container } = renderUI(<FileUploadInput placeholder="Choose…" />)

		const field = screen.getByRole('button', { name: 'Choose…' })

		expect(field).toBe(display(container))

		// Not a read-only text field: AT must not read an edit box that a user cannot type in.
		expect(container.querySelector('input:not([type="file"])')).toBeNull()

		expect(screen.queryByRole('textbox')).toBeNull()
	})

	it('opens the picker when the display button is activated', () => {
		const { container } = renderUI(<FileUploadInput />)

		const click = vi.spyOn(fileInput(container), 'click')

		fireEvent.click(display(container))

		expect(click).toHaveBeenCalledTimes(1)
	})

	it('falls back to a default placeholder when none is provided', () => {
		const { container } = renderUI(<FileUploadInput />)

		expect(display(container)).toHaveTextContent('Select a file')
	})

	it('disables the display button when disabled is set', () => {
		const { container } = renderUI(<FileUploadInput disabled />)

		expect(display(container)).toBeDisabled()
	})

	it('renders the empty-state upload affordance as a button that opens the picker', () => {
		const { container } = renderUI(<FileUploadInput />)

		const input = fileInput(container)

		const click = vi.spyOn(input, 'click')

		fireEvent.click(screen.getByRole('button', { name: 'Browse files' }))

		expect(click).toHaveBeenCalledTimes(1)
	})
})

describe('FileUpload input variant selection', () => {
	it('shows the filename as the value once a file is selected', () => {
		const { container } = renderUI(<FileUploadInput />)

		selectFiles(container, [resume])

		expect(display(container)).toHaveTextContent('resume.pdf')
	})

	it('shows an "x files selected" summary for a multi-file selection', () => {
		const { container } = renderUI(<FileUploadInput multiple />)

		selectFiles(container, [new File(['a'], 'a.png'), new File(['b'], 'b.png')])

		expect(display(container)).toHaveTextContent('2 files selected')
	})

	it('swaps the suffix to a clear button once a file is selected', () => {
		const { container } = renderUI(<FileUploadInput />)

		expect(screen.queryByRole('button', { name: /Clear selected file/ })).not.toBeInTheDocument()

		selectFiles(container, [resume])

		expect(screen.getByRole('button', { name: /^Clear selected files?$/ })).toBeInTheDocument()
	})

	it('clears the selection and restores the placeholder when the clear button is clicked', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(<FileUploadInput placeholder="Choose…" onAccept={onAccept} />)

		selectFiles(container, [resume])

		fireEvent.click(screen.getByRole('button', { name: /^Clear selected files?$/ }))

		expect(display(container)).toHaveTextContent('Choose…')

		expect(onAccept).toHaveBeenLastCalledWith([])
	})
})

describe('FileUpload input variant under headless', () => {
	it('keeps a bare clear button that clears the selection and gives focus back', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(
			<HeadlessProvider>
				<FileUploadInput onAccept={onAccept} />
			</HeadlessProvider>,
		)

		expect(screen.queryByRole('button', { name: /Clear selected file/ })).not.toBeInTheDocument()

		selectFiles(container, [resume])

		const clear = screen.getByRole('button', { name: /^Clear selected files?$/ })

		expect(clear).toHaveAttribute('type', 'button')

		fireEvent.click(clear)

		expect(display(container)).toHaveFocus()

		expect(onAccept).toHaveBeenLastCalledWith([])

		expect(screen.queryByRole('button', { name: /Clear selected file/ })).not.toBeInTheDocument()
	})

	it('gives the display button no cursor class', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<FileUploadInput />
			</HeadlessProvider>,
		)

		expect(display(container).className).not.toMatch(/\bcursor-/)
	})
})

describe('FileUpload button variant under headless', () => {
	it('gives the trigger and the clear button no cursor class', () => {
		const { container } = renderUI(
			<HeadlessProvider>
				<FileUploadButton>Pick</FileUploadButton>
			</HeadlessProvider>,
		)

		selectFiles(container, [resume])

		for (const name of ['Pick', 'Clear selected file']) {
			expect(screen.getByRole('button', { name }).className).not.toMatch(/\bcursor-/)
		}
	})
})

describe('FileUpload button variant', () => {
	it('renders a button with default copy when no children are provided', () => {
		renderUI(<FileUploadButton />)

		expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()
	})

	it('uses children as the button label when provided', () => {
		renderUI(<FileUploadButton>Pick a file</FileUploadButton>)

		expect(screen.getByRole('button', { name: 'Pick a file' })).toBeInTheDocument()
	})

	it('leaves the button enabled when disabled is not set', () => {
		renderUI(<FileUploadButton>Pick</FileUploadButton>)

		expect(screen.getByRole('button', { name: 'Pick' })).not.toBeDisabled()
	})

	it('disables the button when disabled is set', () => {
		renderUI(<FileUploadButton disabled>Pick</FileUploadButton>)

		expect(screen.getByRole('button', { name: 'Pick' })).toBeDisabled()
	})

	it('gives the button the variant it takes', () => {
		renderUI(<FileUploadButton variant="plain">Pick</FileUploadButton>)

		expect(screen.getByRole('button', { name: 'Pick' })).toHaveAttribute('data-variant', 'plain')
	})
})

describe('FileUpload button variant selection', () => {
	it('keeps the Upload trigger and adds a clear button once a file is selected', () => {
		const { container } = renderUI(<FileUploadButton />)

		const input = fileInput(container)

		selectFiles(container, [resume])

		expect(screen.getByRole('button', { name: 'Clear selected file' })).toBeInTheDocument()

		// The trigger stays operable so a different file can be picked.
		const click = vi.spyOn(input, 'click')

		fireEvent.click(screen.getByRole('button', { name: 'Upload' }))

		expect(click).toHaveBeenCalledTimes(1)
	})

	it('clears the selection and removes the clear button when it is clicked', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(<FileUploadButton onAccept={onAccept} />)

		selectFiles(container, [resume])

		fireEvent.click(screen.getByRole('button', { name: 'Clear selected file' }))

		expect(screen.getByRole('button', { name: 'Upload' })).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Clear selected file' })).not.toBeInTheDocument()

		expect(onAccept).toHaveBeenLastCalledWith([])
	})
})

describe('FileUpload + Control', () => {
	it('surfaces invalid and required state onto the hidden file input', () => {
		const { container } = renderUI(
			<Control severity="error" required>
				<FileUploadDrop>Upload</FileUploadDrop>
			</Control>,
		)

		const input = fileInput(container)

		expect(input).toHaveAttribute('aria-invalid', 'true')

		expect(input).toBeRequired()
	})

	it('refuses a submit with no file in a required Control', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ resume: [] }} onSubmit={onSubmit}>
				<Control required>
					<FileUploadDrop name="resume">Upload</FileUploadDrop>
					<Message name="resume" />
				</Control>
			</Form>,
		)

		await act(async () => {
			fireEvent.submit(getSlot(container, 'form'))
		})

		expect(screen.getByText('Fill in this field.')).toBeInTheDocument()

		expect(onSubmit).not.toHaveBeenCalled()
	})

	it('takes `required` and `invalid={false}` as props over the Control', () => {
		const { container } = renderUI(
			<Control severity="error">
				<FileUploadDrop required invalid={false}>
					Upload
				</FileUploadDrop>
			</Control>,
		)

		const input = fileInput(container)

		expect(input).not.toHaveAttribute('aria-invalid')

		expect(input).toBeRequired()
	})

	it('points the hidden file input aria-describedby at the control description and message', () => {
		const { container } = renderUI(
			<Control id="doc" severity="error">
				<Description>PDF only</Description>
				<FileUploadDrop>Upload</FileUploadDrop>
				<Message>A file is required</Message>
			</Control>,
		)

		const describedBy = fileInput(container).getAttribute('aria-describedby')

		expect(describedBy).toContain('doc-description')

		expect(describedBy).toContain('doc-error')
	})

	it('puts the Field id on the hidden input, and the description on both', () => {
		const { container } = renderUI(
			<Control required>
				<Field severity="error">
					<Label>Resume</Label>
					<FileUploadInput />
					<Message>A file is required</Message>
				</Field>
			</Control>,
		)

		const hidden = fileInput(container)

		const field = display(container)

		const label = getSlot<HTMLLabelElement>(container, 'label')

		const messageId = getSlot(container, 'message').id

		expect(hidden.id).not.toBe('')

		expect(label.htmlFor).toBe(hidden.id)

		expect(hidden).toBeRequired()

		expect(hidden.getAttribute('aria-describedby')).toContain(messageId)

		expect(field.id).not.toBe(hidden.id)

		expect(field).not.toBeRequired()

		// The focus lands on the display field, so the message reaches it too.
		expect(field.getAttribute('aria-describedby')).toContain(messageId)
	})

	it('names the hidden input from the Field label, not the placeholder', () => {
		const { container } = renderUI(
			<Field>
				<Label>Resume</Label>
				<FileUploadInput />
			</Field>,
		)

		const hidden = fileInput(container)

		expect(hidden).toHaveAccessibleName('Resume')

		expect(hidden).not.toHaveAttribute('aria-label')
	})

	it('names the display button from the Field label and then the selection', () => {
		const { container } = renderUI(
			<Field>
				<Label>Resume</Label>
				<FileUploadInput />
			</Field>,
		)

		expect(display(container)).toHaveAccessibleName('Resume Select a file')

		selectFiles(container, [resume])

		expect(display(container)).toHaveAccessibleName('Resume resume.pdf')
	})

	it('names the drop zone and its pick trigger from the Field label and marks both invalid', () => {
		const { container } = renderUI(
			<Field severity="error">
				<Label>Resume</Label>
				<FileUploadDrop />
			</Field>,
		)

		const zone = dropzone(container)

		// jsdom hides neither prompt, so only the start of the name is fixed here.
		expect(zone).toHaveAccessibleName(/^Resume Drop files here or click to browse/)

		expect(zone).toHaveAttribute('aria-invalid', 'true')

		selectFiles(container, [resume])

		const pick = present(dropzone(container).querySelector('button'), 'pick trigger')

		expect(pick).toHaveAccessibleName('Resume resume.pdf Select a different file')

		expect(pick).toHaveAttribute('aria-invalid', 'true')
	})

	it('names the pick trigger from the selection outside a Field', () => {
		const { container } = renderUI(<FileUploadDrop />)

		selectFiles(container, [resume])

		const pick = present(dropzone(container).querySelector('button'), 'pick trigger')

		expect(pick).toHaveAccessibleName('resume.pdf Select a different file')

		expect(pick).not.toHaveAttribute('aria-invalid')
	})

	// Only the pick trigger and the clear button take a press in a filled zone,
	// so only they show the pointer. The rest of the zone is a frame.
	it('shows the pointer on the pick trigger, not on the frame of a filled zone', () => {
		const { container } = renderUI(<FileUploadDrop />)

		selectFiles(container, [resume])

		expect(dropzone(container)).not.toHaveClass('cursor-pointer')

		expect(screen.getByRole('button', { name: 'resume.pdf Select a different file' })).toHaveClass(
			'cursor-pointer',
		)
	})

	it.each([
		['drop', <FileUploadDrop key="drop">Upload</FileUploadDrop>],
		['input', <FileUploadInput key="input" />],
		['button', <FileUploadButton key="button">Upload</FileUploadButton>],
	])('disables the hidden input and the %s trigger from a disabled Control', (_, node) => {
		const { container } = renderUI(<Control disabled>{node}</Control>)

		const hidden = fileInput(container)

		expect(hidden).toBeDisabled()

		for (const trigger of screen.getAllByRole('button'))
			expect(trigger.matches(':disabled, [aria-disabled="true"]')).toBe(true)
	})

	it('ignores dropped files under a disabled Control', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(
			<Control disabled>
				<FileUploadDrop onAccept={onAccept}>Upload</FileUploadDrop>
			</Control>,
		)

		dropFiles(container, [resume])

		expect(onAccept).not.toHaveBeenCalled()
	})

	it('keeps the trigger name on the hidden input outside a Field', () => {
		const { container } = renderUI(<FileUploadInput placeholder="Pick a resume" />)

		const hidden = fileInput(container)

		expect(hidden).toHaveAccessibleName('Pick a resume')
	})
})

describe('FileUpload disabled dropzone', () => {
	it('does not light up data-drag-over while disabled', () => {
		const { container } = renderUI(<FileUploadDrop disabled>Upload</FileUploadDrop>)

		const zone = dropzone(container)

		dragIn(zone)

		expect(zone).not.toHaveAttribute('data-drag-over')
	})

	it('ignores dropped files while disabled', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop disabled onAccept={onAccept}>
				Upload
			</FileUploadDrop>,
		)

		dragIn(dropzone(container), [resume])

		dropFiles(container, [resume])

		expect(onAccept).not.toHaveBeenCalled()
	})

	it('accepts dropped files when enabled', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(<FileUploadDrop onAccept={onAccept}>Upload</FileUploadDrop>)

		dropFiles(container, [resume])

		expect(onAccept).toHaveBeenCalledTimes(1)
	})
})

// K4-C01: the `readOnly` prop, a read-only Control, and a locked scope (a Form
// while a submit runs) make the family read-only.
describe('FileUpload read-only', () => {
	const scopes: [string, (node: ReactNode) => ReactElement][] = [
		[
			'the readOnly prop',
			(node) => cloneElement(node as ReactElement<{ readOnly?: boolean }>, { readOnly: true }),
		],
		['a read-only Control', (node) => <Control readOnly>{node}</Control>],
		['a locked scope', (node) => <ControlScope locked>{node}</ControlScope>],
	]

	const files = [resume]

	describe.each(scopes)('in %s', (_, scope) => {
		it.each([
			['drop', <FileUploadDrop key="drop">Upload</FileUploadDrop>],
			['input', <FileUploadInput key="input" />],
			['button', <FileUploadButton key="button">Upload</FileUploadButton>],
		])('keeps the %s triggers enabled and inert, and opens no picker', (_, node) => {
			const { container } = renderUI(scope(node))

			const hidden = fileInput(container)

			const click = vi.spyOn(hidden, 'click')

			expect(hidden).not.toBeDisabled()

			expect(hidden).toHaveAttribute('aria-disabled', 'true')

			// A click on the hidden input, as a screen reader can send, opens no picker.
			expect(fireEvent.click(hidden)).toBe(false)

			click.mockClear()

			for (const trigger of screen.getAllByRole('button')) {
				expect(trigger).not.toBeDisabled()

				expect(trigger).toHaveAttribute('aria-disabled', 'true')

				fireEvent.click(trigger)
			}

			expect(click).not.toHaveBeenCalled()
		})

		it.each([
			['drop', (onAccept: () => void) => <FileUploadDrop onAccept={onAccept} />],
			['input', (onAccept: () => void) => <FileUploadInput onAccept={onAccept} />],
			['button', (onAccept: () => void) => <FileUploadButton onAccept={onAccept} />],
		])('takes no pick in the %s variant', (_, make) => {
			const onAccept = vi.fn()

			const { container } = renderUI(scope(make(onAccept)))

			const triggers = screen.getAllByRole('button')

			selectFiles(container, files)

			expect(onAccept).not.toHaveBeenCalled()

			// A pick swaps in the clear button.
			expect(screen.getAllByRole('button')).toEqual(triggers)
		})

		it('takes no drop, and does not light up data-drag-over', () => {
			const onAccept = vi.fn()

			const { container } = renderUI(scope(<FileUploadDrop onAccept={onAccept} />))

			const zone = dropzone(container)

			dragIn(zone, files)

			expect(zone).not.toHaveAttribute('data-drag-over')

			dropFiles(container, files)

			expect(onAccept).not.toHaveBeenCalled()
		})

		it.each([
			[
				'drop',
				(onAccept: () => void) => <FileUploadDrop defaultValue={files} onAccept={onAccept} />,
			],
			[
				'input',
				(onAccept: () => void) => <FileUploadInput defaultValue={files} onAccept={onAccept} />,
			],
			[
				'button',
				(onAccept: () => void) => <FileUploadButton defaultValue={files} onAccept={onAccept} />,
			],
		])('keeps the selection of the %s variant on a clear', (_, make) => {
			const onAccept = vi.fn()

			renderUI(scope(make(onAccept)))

			const triggers = screen.getAllByRole('button')

			for (const trigger of triggers) fireEvent.click(trigger)

			expect(onAccept).not.toHaveBeenCalled()

			// A clear swaps the clear button out.
			expect(screen.getAllByRole('button')).toEqual(triggers)
		})
	})

	it('keeps the focus on the display button when the scope locks', () => {
		const { container, rerender } = renderUI(
			<ControlScope locked={false}>
				<FileUploadInput />
			</ControlScope>,
		)

		act(() => display(container).focus())

		rerender(
			<ControlScope locked>
				<FileUploadInput />
			</ControlScope>,
		)

		expect(document.activeElement).toBe(display(container))
	})
})

describe('FileUpload constraints', () => {
	it('splits a drop into accepted onAccept and rejected onReject by maxSize', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const small = fileOfSize('small.txt', 50)

		const big = fileOfSize('big.txt', 500)

		const { container } = renderUI(
			<FileUploadDrop multiple maxSize={100} onAccept={onAccept} onReject={onReject}>
				Upload
			</FileUploadDrop>,
		)

		dropFiles(container, [small, big])

		expect(onAccept).toHaveBeenCalledWith([small])

		expect(onReject).toHaveBeenCalledWith([{ file: big, reason: 'size' }])
	})

	it('does not fire onReject when every file satisfies the constraints', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop multiple maxCount={2} onAccept={onAccept} onReject={onReject}>
				Upload
			</FileUploadDrop>,
		)

		dropFiles(container, [fileOfSize('a.txt', 1), fileOfSize('b.txt', 1)])

		expect(onAccept).toHaveBeenCalledWith([
			expect.objectContaining({ name: 'a.txt' }),
			expect.objectContaining({ name: 'b.txt' }),
		])

		expect(onReject).not.toHaveBeenCalled()
	})

	it('takes one dropped file without `multiple`, also with a higher maxCount', () => {
		const onAccept = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop maxCount={2} onAccept={onAccept}>
				Upload
			</FileUploadDrop>,
		)

		dropFiles(container, [fileOfSize('a.txt', 1), fileOfSize('b.txt', 1)])

		expect(onAccept).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({ name: 'a.txt' })])
	})
})

describe('FileUpload announcements', () => {
	it('announces a single selected file by name', async () => {
		const { container } = renderUI(<FileUploadDrop>Upload</FileUploadDrop>)

		selectFiles(container, [resume])

		await expectAnnouncement('Selected resume.pdf')
	})

	it('announces the count and names for a multi-file selection', async () => {
		const { container } = renderUI(<FileUploadDrop multiple>Upload</FileUploadDrop>)

		selectFiles(container, [new File(['a'], 'a.png'), new File(['b'], 'b.png')])

		await expectAnnouncement('Selected 2 files: a.png, b.png')
	})

	// A refused file shows no change on the hidden input. With no Message, the
	// zone speaks the refusal itself, and each caller does not have to (WCAG 4.1.3).
	it('announces a refused file by name and reason', async () => {
		const { container } = renderUI(
			<FileUploadDrop accept="image/*" invalidMessage={null}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [new File(['x'], 'notes.txt', { type: 'text/plain' })])

		await expectAnnouncement(
			/^notes\.txt is not an accepted file type\. Accepted types: image\/\*$/,
		)
	})

	it('names more than one refused file in the plural', async () => {
		const { container } = renderUI(
			<FileUploadDrop multiple maxSize={1} invalidMessage={null}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [fileOfSize('a.txt', 2), fileOfSize('b.txt', 2)])

		await expectAnnouncement(/^a\.txt, b\.txt are too large\. The limit is 1 byte$/)
	})

	// One message for the batch: a second write to the region would replace the
	// first before a screen reader speaks it.
	it('announces the accepted and the refused files of one batch in one message', async () => {
		const { container } = renderUI(
			<FileUploadDrop multiple maxCount={1} invalidMessage={null}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [new File(['a'], 'a.png'), new File(['b'], 'b.png')])

		await expectAnnouncement(
			/^Selected a\.png\. b\.png is over the file limit\. The limit is 1 file$/,
		)
	})

	// A caller of `onReject` shows the refusal, as an error `Message` does, and
	// that message is an alert. A polite refusal text would be lost under it.
	it('leaves the refusal to a caller of onReject', async () => {
		const { container } = renderUI(
			<FileUploadDrop multiple maxCount={1} onReject={() => {}} invalidMessage={null}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [new File(['a'], 'kept.png'), new File(['b'], 'refused.png')])

		await expectAnnouncement(/^Selected kept\.png$/)
	})
})

describe('FileUpload invalidMessage', () => {
	/** A text file, which `accept="image/*"` refuses. */
	const notes = new File(['x'], 'notes.txt', { type: 'text/plain' })

	// The refused file leaves no trace in the field, so a visible text names it
	// and its reason (WCAG 3.3.1).
	it.for([
		[
			'FileUploadButton',
			(ui: ReactNode) => <FileUploadButton accept="image/*">{ui}</FileUploadButton>,
		],
		['FileUploadInput', () => <FileUploadInput accept="image/*" />],
		['FileUploadDrop', (ui: ReactNode) => <FileUploadDrop accept="image/*">{ui}</FileUploadDrop>],
	] as const)('%s shows the refusal below the field, until the next pick', ([, render]) => {
		const { container } = renderUI(render('Upload'))

		selectFiles(container, [notes])

		const message = screen.getByRole('alert')

		expect(message).toHaveTextContent(
			/^notes\.txt is not an accepted file type\. Accepted types: image\/\*$/,
		)

		// Outside a Field, the trigger references the Message itself.
		const trigger = present(
			container.querySelector<HTMLElement>(`[aria-describedby~="${message.id}"]:not(input)`),
			'trigger',
		)

		expect(trigger).toHaveAccessibleDescription(message.textContent ?? '')

		expect(fileInput(container)).toBeDescribedBy(message)

		selectFiles(container, [new File(['x'], 'a.png', { type: 'image/png' })])

		expect(screen.queryByRole('alert')).toBeNull()
	})

	// An alert speaks when it comes into the page. The same text again changes
	// no node, so each refusing batch mounts a new Message.
	it('mounts a new Message for each refusing batch', () => {
		const { container } = renderUI(
			<FileUploadDrop accept="image/*" invalidMessage="Pick an image.">
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [notes])

		const first = screen.getByRole('alert')

		selectFiles(container, [new File(['y'], 'more.txt', { type: 'text/plain' })])

		const second = screen.getByRole('alert')

		expect(second).toHaveTextContent('Pick an image.')

		expect(second).not.toBe(first)
	})

	it('drops the refusal at a clear', () => {
		const { container } = renderUI(
			<FileUploadButton multiple maxCount={1}>
				Upload
			</FileUploadButton>,
		)

		selectFiles(container, [new File(['a'], 'a.png'), new File(['b'], 'b.png')])

		expect(screen.getByRole('alert')).toHaveTextContent(
			/^b\.png is over the file limit\. The limit is 1 file$/,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Clear selected file' }))

		expect(screen.queryByRole('alert')).toBeNull()
	})

	// The alert speaks the refusal, so the live region speaks only the accepted
	// files. A second text would be lost under the alert.
	it('leaves the refusal out of the announcement while the Message shows', async () => {
		const { container } = renderUI(
			<FileUploadDrop multiple maxCount={1}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(container, [new File(['a'], 'kept.png'), new File(['b'], 'refused.png')])

		await expectAnnouncement(/^Selected kept\.png$/)
	})

	it('shows a custom invalidMessage, and none for null', () => {
		const custom = renderUI(
			<FileUploadDrop accept="image/*" invalidMessage="Pick an image.">
				Upload
			</FileUploadDrop>,
		)

		selectFiles(custom.container, [notes])

		expect(screen.getByRole('alert')).toHaveTextContent('Pick an image.')

		custom.unmount()

		const off = renderUI(
			<FileUploadDrop accept="image/*" invalidMessage={null}>
				Upload
			</FileUploadDrop>,
		)

		selectFiles(off.container, [notes])

		expect(screen.queryByRole('alert')).toBeNull()
	})

	it('registers the Message into the description of a Field', () => {
		const { container } = renderUI(
			<Field>
				<Label>Avatar</Label>
				<FileUploadButton accept="image/*" />
			</Field>,
		)

		selectFiles(container, [notes])

		expect(screen.getByRole('button', { name: 'Avatar Upload' })).toHaveAccessibleDescription(
			/^notes\.txt is not an accepted file type/,
		)
	})

	it('drops the refusal at a native form reset', async () => {
		const { container } = renderUI(
			<form>
				<FileUploadButton accept="image/*" />
			</form>,
		)

		selectFiles(container, [notes])

		expect(screen.getByRole('alert')).toBeInTheDocument()

		act(() => present<HTMLFormElement>(container.querySelector('form'), 'form').reset())

		// The reset sync runs in the next frame, after a handler can cancel the reset.
		await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
	})
})

describe('FileUpload drag-over reporting', () => {
	it('reports true when a drag enters and false when it leaves', () => {
		const onDragOverChange = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop onDragOverChange={onDragOverChange}>Upload</FileUploadDrop>,
		)

		const zone = dropzone(container)

		dragIn(zone, [resume])

		expect(onDragOverChange).toHaveBeenCalledExactlyOnceWith(true)

		fireEvent.dragLeave(zone, { dataTransfer: { types: ['Files'], files: makeFileList([resume]) } })

		expect(onDragOverChange).toHaveBeenLastCalledWith(false)

		expect(onDragOverChange).toHaveBeenCalledTimes(2)
	})

	// A text, link, or element drag lists no `'Files'` type. The zone must not
	// light up for it or claim it as a drop target.
	it('ignores a drag that carries no file', () => {
		const onDragOverChange = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop onDragOverChange={onDragOverChange}>Upload</FileUploadDrop>,
		)

		const zone = dropzone(container)

		const dataTransfer = { types: ['text/plain'], files: makeFileList([]) }

		fireEvent.dragEnter(zone, { dataTransfer })

		const notPrevented = fireEvent.dragOver(zone, { dataTransfer })

		expect(zone).not.toHaveAttribute('data-drag-over')

		expect(onDragOverChange).not.toHaveBeenCalledWith(true)

		expect(notPrevented).toBe(true)
	})

	// The depth counter exists because `dragleave` bubbles on every child
	// boundary. The report reads the derived flag, so a crossing inside the zone
	// leaves it untouched.
	it('says nothing while a drag crosses between children of the zone', () => {
		const onDragOverChange = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop onDragOverChange={onDragOverChange}>
				<span data-testid="child">Upload</span>
			</FileUploadDrop>,
		)

		const zone = dropzone(container)

		const child = present(container.querySelector('[data-testid="child"]'), '[data-testid="child"]')

		dragIn(zone, [resume])

		onDragOverChange.mockClear()

		dragIn(child, [resume])

		fireEvent.dragLeave(zone, { dataTransfer: { types: ['Files'], files: makeFileList([resume]) } })

		expect(onDragOverChange).not.toHaveBeenCalled()
	})

	it('reports false on a drop', () => {
		const onDragOverChange = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop onDragOverChange={onDragOverChange}>Upload</FileUploadDrop>,
		)

		dragIn(dropzone(container), [resume])

		dropFiles(container, [resume])

		expect(onDragOverChange).toHaveBeenLastCalledWith(false)
	})

	it('says nothing on mount, and nothing while disabled', () => {
		const onDragOverChange = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop disabled onDragOverChange={onDragOverChange}>
				Upload
			</FileUploadDrop>,
		)

		expect(onDragOverChange).not.toHaveBeenCalled()

		dragIn(dropzone(container))

		expect(onDragOverChange).not.toHaveBeenCalled()
	})
})

describe('FileUpload drop filtering', () => {
	const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' })

	const png = new File(['x'], 'a.png', { type: 'image/png' })

	const jpg = new File(['x'], 'b.jpg', { type: 'image/jpeg' })

	it('routes a dropped file outside accept to onReject with reason "type"', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const { container } = renderUI(
			<FileUploadDrop accept="image/*" multiple onAccept={onAccept} onReject={onReject} />,
		)

		dropFiles(container, [pdf, png])

		expect(onAccept).toHaveBeenCalledWith([png])

		expect(onReject).toHaveBeenCalledWith([{ file: pdf, reason: 'type' }])
	})

	it('keeps the first file of a multi-file drop without multiple', () => {
		const onAccept = vi.fn()

		const onReject = vi.fn()

		const { container } = renderUI(<FileUploadDrop onAccept={onAccept} onReject={onReject} />)

		dropFiles(container, [png, jpg])

		expect(onAccept).toHaveBeenCalledWith([png])

		expect(onReject).toHaveBeenCalledWith([{ file: jpg, reason: 'count' }])

		expect(screen.getByText('a.png')).toBeInTheDocument()
	})
})

describe('FileUpload field wiring', () => {
	/** Renders `control` in a Field with the Label "Resume" and the Description "A PDF, up to 1 MB." */
	function renderInField(control: ReactElement) {
		return renderUI(
			<Field>
				<Label>Resume</Label>
				<Description>A PDF, up to 1 MB.</Description>
				{control}
			</Field>,
		)
	}

	it.for([
		['FileUploadInput', <FileUploadInput key="input" />, 'Resume Select a file'],
		['FileUploadDrop', <FileUploadDrop key="drop" />, /^Resume Drop files here/],
		['FileUploadButton', <FileUploadButton key="button" />, 'Resume Upload'],
	] as const)(
		'names and describes the visible trigger of %s from the Field',
		([_, control, name]) => {
			renderInField(control)

			const trigger = screen.getByRole('button', { name })

			expect(trigger).toHaveAccessibleDescription('A PDF, up to 1 MB.')
		},
	)

	it('describes the pick trigger of a filled drop zone from the Field', () => {
		const { container } = renderInField(<FileUploadDrop />)

		selectFiles(container, [resume])

		expect(
			screen.getByRole('button', { name: 'Resume resume.pdf Select a different file' }),
		).toHaveAccessibleDescription('A PDF, up to 1 MB.')
	})

	it('describes the visible trigger with the error Message of the Field', () => {
		renderUI(
			<Field severity="error">
				<Label>Resume</Label>
				<FileUploadButton />
				<Message>Select a PDF.</Message>
			</Field>,
		)

		const trigger = screen.getByRole('button', { name: 'Resume Upload' })

		expect(trigger).toHaveAccessibleDescription('Select a PDF.')
	})

	it('marks the visible trigger of FileUploadButton invalid from the Field', () => {
		renderUI(
			<Field severity="error">
				<Label>Resume</Label>
				<FileUploadButton />
				<Message>Select a PDF.</Message>
			</Field>,
		)

		expect(screen.getByRole('button', { name: 'Resume Upload' })).toHaveAttribute(
			'aria-invalid',
			'true',
		)
	})

	it.for([
		['FileUploadInput', <FileUploadInput key="input" />, 'Resume Select a file'],
		['FileUploadDrop', <FileUploadDrop key="drop" />, /^Resume Drop files here/],
		['FileUploadButton', <FileUploadButton key="button" />, 'Resume Upload'],
	] as const)(
		'moves focus from the hidden input of %s to its visible trigger',
		([_, control, name]) => {
			const { container } = renderInField(control)

			act(() => fileInput(container).focus())

			expect(screen.getByRole('button', { name })).toHaveFocus()
		},
	)

	it('moves focus from the hidden input of a filled drop zone to its pick trigger', () => {
		const { container } = renderInField(<FileUploadDrop />)

		selectFiles(container, [resume])

		act(() => fileInput(container).focus())

		expect(
			screen.getByRole('button', { name: 'Resume resume.pdf Select a different file' }),
		).toHaveFocus()
	})

	it('gives the first invalid file field the focus on its visible trigger at a refused submit', async () => {
		renderUI(
			<Form
				defaultValues={{ files: [] as File[], note: '' }}
				validate={{ files: (files) => (files.length > 0 ? undefined : 'Select a file.') }}
				onSubmit={() => {}}
			>
				<Field>
					<Label>Resume</Label>
					<FileUploadButton name="files" />
					<Message name="files" />
				</Field>
				<button type="submit">Submit</button>
			</Form>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

		await act(() => Promise.resolve())

		expect(screen.getByRole('button', { name: 'Resume Upload' })).toHaveFocus()
	})
})

describe('FileUpload focus handoff', () => {
	it('moves focus from the empty drop zone to the pick trigger after a pick', () => {
		const { container } = renderUI(<FileUploadDrop />)

		dropzone(container).focus()

		selectFiles(container, [resume])

		expect(screen.getByRole('button', { name: 'resume.pdf Select a different file' })).toHaveFocus()
	})

	it('moves focus from the clear button to the empty drop zone', () => {
		const { container } = renderUI(<FileUploadDrop />)

		selectFiles(container, [resume])

		const reset = screen.getByRole('button', { name: 'Clear selected file' })

		reset.focus()

		fireEvent.click(reset)

		expect(dropzone(container)).toHaveFocus()
	})

	it('leaves focus alone when a drop lands while focus is outside the zone', () => {
		const { container } = renderUI(
			<>
				<button type="button">Elsewhere</button>
				<FileUploadDrop />
			</>,
		)

		const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })

		elsewhere.focus()

		dropFiles(container, [resume])

		expect(elsewhere).toHaveFocus()
	})

	// A re-pick in the filled state keeps the state, so no swap uses the note
	// that focus was in the zone. A later swap from `children` must not use it.
	it('leaves focus alone when a children swap follows a re-pick', () => {
		const { container, rerender } = renderUI(
			<>
				<button type="button">Elsewhere</button>
				<FileUploadDrop />
			</>,
		)

		selectFiles(container, [resume])

		// The focus arms the truncation measure of the label, which renders.
		act(() => screen.getByRole('button', { name: 'resume.pdf Select a different file' }).focus())

		selectFiles(container, [new File(['y'], 'cover.pdf')])

		const elsewhere = screen.getByRole('button', { name: 'Elsewhere' })

		elsewhere.focus()

		rerender(
			<>
				<button type="button">Elsewhere</button>
				<FileUploadDrop>Upload</FileUploadDrop>
			</>,
		)

		expect(elsewhere).toHaveFocus()
	})

	it('moves focus from the button variant clear button to the trigger', () => {
		const { container } = renderUI(<FileUploadButton />)

		selectFiles(container, [resume])

		const reset = screen.getByRole('button', { name: 'Clear selected file' })

		reset.focus()

		fireEvent.click(reset)

		expect(screen.getByRole('button', { name: 'Upload' })).toHaveFocus()
	})

	it('moves focus from the input variant clear button to the field', () => {
		const { container } = renderUI(<FileUploadInput />)

		selectFiles(container, [resume])

		const clear = screen.getByRole('button', { name: /^Clear selected files?$/ })

		clear.focus()

		fireEvent.click(clear)

		expect(display(container)).toHaveFocus()
	})

	it('moves focus from the input variant Browse button to the field before the picker opens', () => {
		const { container } = renderUI(<FileUploadInput />)

		const browse = screen.getByRole('button', { name: 'Browse files' })

		browse.focus()

		fireEvent.click(browse)

		expect(display(container)).toHaveFocus()
	})
})

describe('FileUpload value binding', () => {
	it('shows a defaultValue selection when uncontrolled', () => {
		const { container } = renderUI(<FileUploadInput defaultValue={[new File(['x'], 'seed.pdf')]} />)

		expect(display(container)).toHaveTextContent('seed.pdf')
	})

	it('shows a controlled value and reports a pick through onValueChange', () => {
		const onValueChange = vi.fn()

		const picked = new File(['y'], 'picked.pdf')

		const { container } = renderUI(
			<FileUploadInput value={[new File(['x'], 'held.pdf')]} onValueChange={onValueChange} />,
		)

		selectFiles(container, [picked])

		expect(onValueChange).toHaveBeenLastCalledWith([picked])

		// The owner did not take the pick, so the display keeps the held file.
		expect(display(container)).toHaveTextContent('held.pdf')
	})

	it('reports a clear through onValueChange as an empty list', () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(<FileUploadInput onValueChange={onValueChange} />)

		selectFiles(container, [resume])

		fireEvent.click(screen.getByRole('button', { name: /^Clear selected files?$/ }))

		expect(onValueChange).toHaveBeenLastCalledWith([])
	})

	it('binds to a Form field by name, submits the files, and follows a Form reset', async () => {
		const onSubmit = vi.fn()

		const { container } = renderUI(
			<Form defaultValues={{ files: [] as File[] }} onSubmit={onSubmit}>
				<FileUploadInput name="files" placeholder="Select a file" />
				<button type="reset">Reset</button>
				<button type="submit">Submit</button>
			</Form>,
		)

		selectFiles(container, [resume])

		expect(display(container)).toHaveTextContent('resume.pdf')

		fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

		await act(() => Promise.resolve())

		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({ files: [resume] }),
			expect.anything(),
		)

		selectFiles(container, [new File(['x'], 'other.pdf')])

		fireEvent.click(screen.getByRole('button', { name: 'Reset' }))

		// The reset goes back to the files that the submit saved.
		expect(display(container)).toHaveTextContent('resume.pdf')
	})

	it('marks the field invalid from a bound Form error', async () => {
		const { container } = renderUI(
			<Form
				defaultValues={{ files: [] as File[] }}
				validate={{ files: (v) => ((v as File[]).length === 0 ? 'Pick a file' : undefined) }}
			>
				<FileUploadInput name="files" />
				<button type="submit">Submit</button>
			</Form>,
		)

		fireEvent.click(screen.getByRole('button', { name: 'Submit' }))

		await act(() => Promise.resolve())

		expect(fileInput(container)).toHaveAttribute('aria-invalid', 'true')

		expect(display(container)).toHaveAttribute('aria-invalid', 'true')
	})

	it('goes back to defaultValue on a native form reset when uncontrolled', async () => {
		const { container } = renderUI(
			<form>
				<FileUploadDrop />
				<button type="reset">Reset form</button>
			</form>,
		)

		selectFiles(container, [resume])

		expect(screen.getByText('resume.pdf')).toBeInTheDocument()

		fireEvent.click(screen.getByRole('button', { name: 'Reset form' }))

		await act(() => new Promise(requestAnimationFrame))

		expect(screen.getByText('Drop files here or click to browse')).toBeInTheDocument()
	})
})
