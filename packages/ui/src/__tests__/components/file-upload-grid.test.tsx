import type { ReactElement } from 'react'
import { StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Description, Field, Label } from '../../components/fieldset'
import type { FileUploadPhoto } from '../../components/file-upload'
import { FileUploadGrid } from '../../components/file-upload'
import { Form } from '../../modules/form'
import { ControlScope } from '../../primitives/control/context'
import {
	act,
	expectAnnouncement,
	fireEvent,
	getSlot,
	makeFileList,
	present,
	renderUI,
	screen,
	setupUser,
	waitFor,
} from '../helpers'

/** Stored photos with the given keys. */
function stored(...keys: string[]): FileUploadPhoto[] {
	return keys.map((key) => ({ key, url: `https://photos.test/${key}.png` }))
}

function png(name = 'new.png') {
	return new File(['x'], name, { type: 'image/png' })
}

function fileInput(root: ParentNode = document) {
	return present<HTMLInputElement>(root.querySelector('input[type="file"]'), 'input[type="file"]')
}

/** Selects `files` through the hidden input, as the native picker does. */
function pick(...files: File[]) {
	fireEvent.change(fileInput(), { target: { files: makeFileList(files) } })
}

function paste(target: Element, ...files: File[]) {
	return fireEvent.paste(target, {
		clipboardData: { files: makeFileList(files), types: ['Files'] },
	})
}

function tiles() {
	return [...document.querySelectorAll<HTMLElement>('[data-slot="file-upload-tile"]')]
}

/** The keys of the photos in the order of the page. */
function keys() {
	return tiles().map((tile) => tile.dataset.key)
}

function removeButton(position: number) {
	return screen.getByRole('button', { name: `Remove photo ${position}` })
}

/**
 * The button of the photo at `position`. jsdom loads no image, and a photo is
 * disabled until its image gives a size, so the helper loads it first.
 */
function photo(position: number) {
	const button = getSlot<HTMLButtonElement>(
		present(tiles()[position - 1], `tile ${position}`),
		'lightbox-trigger',
	)

	if (!button.disabled) return button

	const image = present(button.querySelector('img'), 'img')

	Object.defineProperties(image, { naturalWidth: { value: 800 }, naturalHeight: { value: 600 } })

	fireEvent.load(image)

	return button
}

/** The next photos that the last call of `spy` gave. */
function lastPhotos(spy: ReturnType<typeof vi.fn>): FileUploadPhoto[] {
	return spy.mock.lastCall?.[0]
}

let made = 0

const createObjectURL = vi.fn(() => `blob:${++made}`)

const revokeObjectURL = vi.fn()

beforeEach(() => {
	made = 0

	createObjectURL.mockClear()

	revokeObjectURL.mockClear()

	vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
})

describe('FileUploadGrid photos', () => {
	it('adds the picked files after the stored photos, each with its own key', () => {
		const onValueChange = vi.fn()

		renderUI(<FileUploadGrid defaultValue={stored('a')} onValueChange={onValueChange} />)

		const files = [png('1.png'), png('2.png')]

		pick(...files)

		const next = lastPhotos(onValueChange)

		expect(next.map((photo) => ('file' in photo ? photo.file : photo.key))).toEqual(['a', ...files])

		expect(new Set(next.map((photo) => photo.key)).size).toBe(3)

		expect(tiles()).toHaveLength(3)
	})

	it('adds the files of a drop on the grid', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		fireEvent.drop(getSlot(document.body, 'file-upload-grid'), {
			dataTransfer: { types: ['Files'], files: makeFileList([png()]) },
		})

		expect(tiles()).toHaveLength(2)
	})

	it('frames the photos while a file is over the grid', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		expect(document.querySelector('[data-drag-over]')).toBeNull()

		fireEvent.dragEnter(getSlot(document.body, 'file-upload-grid'), {
			dataTransfer: { types: ['Files'], files: makeFileList([]) },
		})

		expect(document.querySelector('[data-drag-over]')).not.toBeNull()
	})

	it('has the add button below the photos, and not in their list', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		const add = screen.getByRole('button', { name: 'Add photos' })

		const list = screen.getByRole('list')

		expect(list).not.toContainElement(add)

		expect(list.compareDocumentPosition(add)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
	})

	it('removes a photo', () => {
		const onValueChange = vi.fn()

		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} onValueChange={onValueChange} />)

		fireEvent.click(removeButton(1))

		expect(lastPhotos(onValueChange)).toEqual(stored('b'))

		expect(keys()).toEqual(['b'])
	})

	it('shows the photos of a controlled value, and no photo for null', () => {
		const { rerender } = renderUI(<FileUploadGrid value={stored('a')} />)

		fireEvent.click(removeButton(1))

		expect(keys()).toEqual(['a'])

		rerender(<FileUploadGrid value={null} />)

		expect(tiles()).toHaveLength(0)
	})

	it('leaves the menu of the browser on a single photo, which cannot move', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		// `fireEvent` gives false for an event that a handler took.
		expect(fireEvent.contextMenu(photo(1))).toBe(true)

		expect(photo(1)).not.toHaveAccessibleDescription()
	})

	it('names the group, and gives way to the Label of a Field', () => {
		const { unmount } = renderUI(<FileUploadGrid />)

		expect(screen.getByRole('group', { name: 'Photos' })).toBeInTheDocument()

		unmount()

		renderUI(
			<Field>
				<Label>Visit</Label>
				<FileUploadGrid />
			</Field>,
		)

		expect(screen.getByRole('group', { name: 'Visit' })).toBeInTheDocument()

		expect(screen.getByRole('button', { name: /^Visit Drop photos here/ })).toBeInTheDocument()
	})

	it('opens a photo in the viewer', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} />)

		fireEvent.click(photo(2))

		expect(screen.getByRole('dialog', { name: 'Photos' })).toBeInTheDocument()
	})

	it('shows the progress of a photo that uploads, and of no other', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} progress={new Map([['b', 0.25]])} />)

		const gauge = screen.getByRole('progressbar', { name: 'Photo 2 upload' })

		expect(gauge).toHaveAttribute('aria-valuenow', '0.25')

		expect(screen.getAllByRole('progressbar')).toHaveLength(1)
	})

	it('has no remove button on a photo that uploads', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} progress={new Map([['b', 0]])} />)

		expect(removeButton(1)).toBeInTheDocument()

		expect(screen.queryByRole('button', { name: 'Remove photo 2' })).toBeNull()
	})

	it('shows the gauge of a photo that waits at 0', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} progress={new Map([['a', 0]])} />)

		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
	})
})

describe('FileUploadGrid limit', () => {
	it('counts the photos that it holds, and names the whole limit in the refusal', () => {
		const onReject = vi.fn()

		const files = [png('1.png'), png('2.png'), png('3.png')]

		renderUI(<FileUploadGrid defaultValue={stored('a')} maxCount={3} onReject={onReject} />)

		pick(...files)

		expect(tiles()).toHaveLength(3)

		expect(onReject).toHaveBeenCalledWith([{ file: files[2], reason: 'count' }])

		expect(screen.getByRole('alert')).toHaveTextContent('3 files')
	})

	it('has no add button while it is full', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} maxCount={2} />)

		expect(screen.queryByRole('button', { name: 'Add photos' })).toBeNull()

		fireEvent.click(removeButton(1))

		expect(screen.getByRole('button', { name: 'Add photos' })).toBeInTheDocument()
	})

	it('refuses each file of a drop while it is full', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} maxCount={2} />)

		fireEvent.drop(getSlot(document.body, 'file-upload-grid'), {
			dataTransfer: { types: ['Files'], files: makeFileList([png()]) },
		})

		expect(keys()).toEqual(['a', 'b'])

		expect(screen.getByRole('alert')).toBeInTheDocument()
	})

	it.each([
		['its default text', undefined],
		['the text of the caller', 'Too many photos.'],
	])('drops the refusal with %s when a photo leaves', (_, invalidMessage) => {
		renderUI(
			<FileUploadGrid defaultValue={stored('a')} maxCount={1} invalidMessage={invalidMessage} />,
		)

		pick(png())

		expect(screen.getByRole('alert')).toBeInTheDocument()

		fireEvent.click(removeButton(1))

		expect(screen.queryByRole('alert')).toBeNull()

		expect(document.querySelector('[aria-invalid="true"]')).toBeNull()
	})
})

describe('FileUploadGrid focus', () => {
	it('goes to the photo that takes the place of a removed photo', async () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b', 'c')} />)

		act(() => removeButton(2).focus())

		fireEvent.click(removeButton(2))

		await waitFor(() => expect(removeButton(2)).toHaveFocus())

		fireEvent.click(removeButton(2))

		await waitFor(() => expect(removeButton(1)).toHaveFocus())
	})

	it('goes to the drop zone after the last photo leaves', async () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		act(() => removeButton(1).focus())

		fireEvent.click(removeButton(1))

		await waitFor(() =>
			expect(screen.getByRole('button', { name: /Drop photos here/ })).toHaveFocus(),
		)
	})

	it('goes from the drop zone to the add button after the first pick', async () => {
		renderUI(<FileUploadGrid />)

		act(() => screen.getByRole('button', { name: /Drop photos here/ }).focus())

		pick(png())

		await waitFor(() => expect(screen.getByRole('button', { name: 'Add photos' })).toHaveFocus())
	})

	it('goes to the last photo when a pick fills the grid', async () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} maxCount={3} />)

		act(() => screen.getByRole('button', { name: 'Add photos' }).focus())

		pick(png(), png())

		await waitFor(() => expect(removeButton(3)).toHaveFocus())
	})
})

describe('FileUploadGrid focus on a photo that uploads', () => {
	const uploading = new Map([['b', 0.5]])

	it('goes to the thumbnail when it takes the place of a removed photo', async () => {
		renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} progress={uploading} />)

		photo(2)

		act(() => removeButton(1).focus())

		fireEvent.click(removeButton(1))

		await waitFor(() => expect(photo(1)).toHaveFocus())
	})

	it('goes to the last thumbnail when the grid fills', async () => {
		const { rerender } = renderUI(
			<FileUploadGrid value={stored('a', 'b')} maxCount={3} progress={uploading} />,
		)

		photo(2)

		act(() => screen.getByRole('button', { name: 'Add photos' }).focus())

		rerender(<FileUploadGrid value={stored('a', 'b')} maxCount={2} progress={uploading} />)

		await waitFor(() => expect(photo(2)).toHaveFocus())
	})

	it('goes to a control of the grid while the last thumbnail loads', async () => {
		const { rerender } = renderUI(
			<FileUploadGrid value={stored('a')} maxCount={2} progress={uploading} />,
		)

		photo(1)

		act(() => screen.getByRole('button', { name: 'Add photos' }).focus())

		rerender(<FileUploadGrid value={stored('a', 'b')} maxCount={2} progress={uploading} />)

		await waitFor(() => expect(photo(1)).toHaveFocus())
	})
})

describe('FileUploadGrid order', () => {
	/** Renders six photos in rows of three. jsdom has no layout, so the test gives the columns. */
	function renderRows(count = 6) {
		const onValueChange = vi.fn()

		renderUI(
			<FileUploadGrid
				defaultValue={stored(...['a', 'b', 'c', 'd', 'e', 'f'].slice(0, count))}
				onValueChange={onValueChange}
			/>,
		)

		present(tiles()[0]?.parentElement, 'list').style.gridTemplateColumns = '96px 96px 96px'

		return onValueChange
	}

	/** Lifts the photo at `position` and presses `pressed` on it. */
	function lift(position: number, ...pressed: string[]) {
		const button = photo(position)

		act(() => button.focus())

		for (const key of [' ', ...pressed]) fireEvent.keyDown(button, { key })
	}

	it.each([
		['ArrowRight', 1, 'b,a,c,d,e,f'],
		['ArrowLeft', 4, 'a,b,d,c,e,f'],
		['ArrowDown', 2, 'a,c,d,e,b,f'],
		['ArrowUp', 5, 'a,e,b,c,d,f'],
		['ArrowUp', 2, 'a,b,c,d,e,f'],
		['ArrowDown', 5, 'a,b,c,d,e,f'],
	])('moves a lifted photo with %s from place %i', (key, position, order) => {
		renderRows()

		lift(position, key)

		expect(keys().join()).toBe(order)
	})

	it('moves a photo down into a short last row, to its end', () => {
		renderRows(4)

		lift(3, 'ArrowDown')

		expect(keys().join()).toBe('a,b,d,c')
	})

	it('puts the photo back on Escape', () => {
		renderRows()

		lift(1, 'ArrowRight', 'Escape')

		expect(keys().join()).toBe('a,b,c,d,e,f')
	})

	it('marks a lifted photo, until it loses the focus', () => {
		renderRows()

		lift(2)

		expect(tiles()[1]).toHaveAttribute('data-lifted')

		expect(photo(2)).toHaveAttribute('data-dragging')

		act(() => photo(2).blur())

		expect(tiles()[1]).not.toHaveAttribute('data-lifted')
	})

	it('opens no viewer with the Space that lifts a photo or the Enter that drops it', async () => {
		renderRows()

		const user = setupUser()

		const button = photo(1)

		act(() => button.focus())

		await user.keyboard(' ')

		expect(tiles()[0]).toHaveAttribute('data-lifted')

		await user.keyboard('{Enter}')

		expect(tiles()[0]).not.toHaveAttribute('data-lifted')

		expect(screen.queryByRole('dialog')).toBeNull()

		await user.keyboard('{Enter}')

		expect(screen.getByRole('dialog', { name: 'Photos' })).toBeInTheDocument()
	})

	it('describes the keys that move a photo', () => {
		renderRows()

		expect(photo(1)).toHaveAccessibleDescription(/^To pick up an item, press Space/)
	})

	it('moves photos whose images do not load with the keys', () => {
		renderRows(3)

		for (const image of screen.getAllByRole('img')) fireEvent.error(image)

		const box = screen.getByRole('button', { name: 'Photo 1 of 3' })

		expect(box).toHaveAccessibleDescription(/^To pick up an item, press Space/)

		act(() => box.focus())

		for (const key of [' ', 'ArrowRight', ' ', 'ArrowRight']) {
			fireEvent.keyDown(document.activeElement ?? document.body, { key })
		}

		expect(keys().join()).toBe('b,a,c')

		expect(screen.getByRole('button', { name: 'Photo 3 of 3' })).toHaveFocus()
	})

	it('takes the release of the Space that lifts a photo, which Firefox reads as a press', () => {
		renderRows()

		const button = photo(1)

		// `fireEvent` gives false for an event that a handler canceled.
		expect(fireEvent.keyUp(button, { key: ' ' })).toBe(true)

		fireEvent.keyDown(button, { key: ' ' })

		expect(fireEvent.keyUp(button, { key: ' ' })).toBe(false)
	})

	it('moves the focus between the photos with the arrow keys', () => {
		renderRows()

		for (const position of [1, 2]) photo(position)

		act(() => photo(1).focus())

		fireEvent.keyDown(photo(1), { key: 'ArrowRight' })

		expect(photo(2)).toHaveFocus()
	})

	it('drops a lift when the grid turns read-only', () => {
		const { rerender } = renderUI(<FileUploadGrid defaultValue={stored('a', 'b')} />)

		lift(1)

		rerender(<FileUploadGrid readOnly defaultValue={stored('a', 'b')} />)

		expect(tiles()[0]).not.toHaveAttribute('data-lifted')
	})

	it('moves a photo to the side that the key or the menu names in right-to-left text', async () => {
		renderUI(
			<div dir="rtl" style={{ direction: 'rtl' }}>
				<FileUploadGrid defaultValue={stored('a', 'b', 'c')} />
			</div>,
		)

		lift(1, 'ArrowLeft', ' ')

		expect(keys().join()).toBe('b,a,c')

		fireEvent.contextMenu(photo(1))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Move left' }))

		expect(keys().join()).toBe('a,b,c')
	})

	it('announces a photo by its place', async () => {
		renderRows()

		lift(2, 'ArrowDown')

		await expectAnnouncement('Photo 2 moved to position 5 of 6', 'assertive')
	})

	it('moves a photo from its menu', async () => {
		renderRows()

		fireEvent.contextMenu(photo(2))

		fireEvent.click(await screen.findByRole('menuitem', { name: 'Move to end' }))

		expect(keys().join()).toBe('a,c,d,e,f,b')
	})
})

describe('FileUploadGrid paste', () => {
	const inForm = (field: ReactElement) => (
		<div data-testid="panel" tabIndex={-1}>
			<button type="button">Close</button>
			<Form defaultValues={{}}>
				<input aria-label="Name" />
				{field}
			</Form>
		</div>
	)

	it('takes a picture that the reader pastes in another field of the form', () => {
		renderUI(inForm(<FileUploadGrid />))

		paste(screen.getByRole('textbox', { name: 'Name' }), png())

		expect(tiles()).toHaveLength(1)
	})

	it('takes a paste on the panel around the form', () => {
		renderUI(inForm(<FileUploadGrid />))

		paste(screen.getByTestId('panel'), png())

		expect(tiles()).toHaveLength(1)
	})

	it.each([
		['with no focus', () => document.body],
		['outside the form', () => screen.getByRole('button', { name: 'Close' })],
	])('leaves a paste %s alone', (_, target) => {
		renderUI(inForm(<FileUploadGrid />))

		paste(target(), png())

		expect(tiles()).toHaveLength(0)
	})

	it('leaves a paste in another grid to it', () => {
		renderUI(
			inForm(
				<>
					<FileUploadGrid data-testid="first" />
					<FileUploadGrid data-testid="second" />
				</>,
			),
		)

		paste(screen.getByTestId('second'), png())

		expect(tiles()).toHaveLength(1)

		expect(screen.getByTestId('second')).toContainElement(present(tiles()[0], 'tile'))
	})

	it('gives a paste outside the grids of a form to one of them', () => {
		renderUI(
			inForm(
				<>
					<FileUploadGrid />
					<FileUploadGrid />
				</>,
			),
		)

		paste(screen.getByRole('textbox', { name: 'Name' }), png())

		expect(tiles()).toHaveLength(1)
	})

	it('leaves a paste that a field took', () => {
		renderUI(
			inForm(
				<>
					<textarea aria-label="Review" onPaste={(event) => event.preventDefault()} />
					<FileUploadGrid />
				</>,
			),
		)

		paste(screen.getByRole('textbox', { name: 'Review' }), png())

		expect(tiles()).toHaveLength(0)
	})

	it('takes a paste on the grid with no form', () => {
		renderUI(<FileUploadGrid />)

		paste(screen.getByRole('button', { name: /Drop photos here/ }), png())

		expect(tiles()).toHaveLength(1)
	})
})

describe('FileUploadGrid states', () => {
	it.each([
		['disabled', <FileUploadGrid key="g" disabled defaultValue={stored('a', 'b')} />],
		['readOnly', <FileUploadGrid key="g" readOnly defaultValue={stored('a', 'b')} />],
		[
			'locked by its form',
			<ControlScope key="g" locked>
				<FileUploadGrid defaultValue={stored('a', 'b')} />
			</ControlScope>,
		],
	])('takes no change while it is %s', (_, element) => {
		renderUI(element)

		expect(screen.queryByRole('button', { name: /^Remove photo/ })).toBeNull()

		paste(getSlot(document.body, 'file-upload-grid'), png())

		const button = photo(1)

		fireEvent.keyDown(button, { key: ' ' })

		fireEvent.keyDown(button, { key: 'ArrowRight' })

		// `fireEvent` gives false for an event that the move menu took.
		expect(fireEvent.contextMenu(button)).toBe(true)

		expect(keys()).toEqual(['a', 'b'])
	})

	it('meets `required` with a stored photo', () => {
		renderUI(<FileUploadGrid required defaultValue={stored('a')} />)

		expect(fileInput().required).toBe(false)

		fireEvent.click(removeButton(1))

		expect(fileInput().required).toBe(true)
	})

	it('goes back to its first photos on a form reset, and drops the refusal', async () => {
		const { container } = renderUI(
			<form>
				<FileUploadGrid defaultValue={stored('a', 'b')} accept="image/*" />
			</form>,
		)

		fireEvent.click(removeButton(1))

		pick(new File(['x'], 'a.txt', { type: 'text/plain' }))

		expect(screen.getByRole('alert')).toBeInTheDocument()

		act(() => present<HTMLFormElement>(container.querySelector('form'), 'form').reset())

		await waitFor(() => expect(keys()).toEqual(['a', 'b']))

		expect(screen.queryByRole('alert')).toBeNull()
	})

	it('describes the drop zone with the Description of its Field', () => {
		renderUI(
			<Field>
				<Label>Photos</Label>
				<FileUploadGrid />
				<Description>JPEG only</Description>
			</Field>,
		)

		expect(screen.getByRole('button', { name: /Drop photos here/ })).toHaveAccessibleDescription(
			'JPEG only',
		)
	})
})

describe('FileUploadGrid previews', () => {
	it('makes one object URL for a new file, and keeps it through a move', () => {
		renderUI(<FileUploadGrid defaultValue={stored('a')} />)

		pick(png())

		const image = () => document.querySelector('img[src="blob:1"]')

		expect(image()).not.toBeNull()

		fireEvent.keyDown(photo(2), { key: ' ' })

		fireEvent.keyDown(photo(2), { key: 'ArrowLeft' })

		expect(image()).not.toBeNull()

		expect(createObjectURL).toHaveBeenCalledTimes(1)

		expect(revokeObjectURL).not.toHaveBeenCalled()
	})

	it('keeps a live URL through the second effect run of StrictMode', () => {
		const { rerender } = renderUI(<StrictMode>{null}</StrictMode>)

		// React runs the effects twice for a component that mounts in a StrictMode
		// that is already on the page.
		rerender(
			<StrictMode>
				<FileUploadGrid defaultValue={[{ key: 'new', file: png() }]} />
			</StrictMode>,
		)

		const src = document.querySelector('img')?.getAttribute('src')

		expect(src).toMatch(/^blob:/)

		expect(revokeObjectURL).not.toHaveBeenCalledWith(src)
	})

	it('revokes the URL of a file that leaves, and each URL on unmount', () => {
		const { unmount } = renderUI(<FileUploadGrid />)

		pick(png('1.png'), png('2.png'))

		fireEvent.click(removeButton(1))

		expect(revokeObjectURL.mock.calls).toEqual([['blob:1']])

		unmount()

		expect(revokeObjectURL.mock.calls).toEqual([['blob:1'], ['blob:2']])
	})
})
