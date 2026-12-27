// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { FormDrawer } from '../form-drawer'
import type { Photo } from '../photos'
import { PhotosField } from '../photos'

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()
})

/** Picks the files on the file input of the photo field. */
async function pick(...names: string[]) {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]')

	if (input === null) throw new Error('The field has no file input.')

	const files = names.map(
		(name) => new File(['x'], name, { type: name.endsWith('.png') ? 'image/png' : 'image/gif' }),
	)

	await act(async () => {
		fireEvent.change(input, { target: { files } })
	})
}

/** Renders the field in a form that edits a record with `photos`. */
const renderField = (photos: Photo[] = []) =>
	render(
		<FormDrawer
			open
			onOpenChange={() => {}}
			title="Edit place"
			submit="Save"
			editing
			formKey="a"
			draft="user:a"
			defaultValues={{ photos }}
			validate={undefined}
			onSubmit={async () => undefined}
		>
			<PhotosField progress={new Map()} stored={photos} />
		</FormDrawer>,
		{ wrapper: UIProvider },
	)

describe('PhotosField', () => {
	it('gives the photos of a draft the addresses that the record has now', async () => {
		const photo = (key: string, turn: string) => ({
			key,
			url: `https://photos.test/${key}?${turn}`,
			originalUrl: `https://photos.test/${key}/full?${turn}`,
		})

		const photos = (turn: string) => [photo('a', turn), photo('b', turn)]

		const sources = () =>
			[...document.querySelectorAll('img')].map((image) => image.getAttribute('src'))

		const { unmount } = renderField(photos('old'))

		fireEvent.click(screen.getAllByRole('button', { name: /^Remove/ })[0] as HTMLElement)

		await waitFor(() => expect(sources()).toEqual(['https://photos.test/b?old']))

		// The unmount writes the draft, and the next form reads it.
		unmount()

		renderField(photos('new'))

		expect(sources()).toEqual(['https://photos.test/b?new'])
	})

	it('names more than one refused file in the plural', async () => {
		renderField()

		await pick('a.gif', 'b.gif')

		expect(document.body.textContent).toContain('a.gif, b.gif are not JPEG, PNG, or WebP images.')
	})

	it('shows the refusal in an alert', async () => {
		renderField()

		await pick('a.gif')

		expect(screen.getByRole('alert').textContent).toBe('a.gif is not a JPEG, PNG, or WebP image.')
	})

	it('names one refused file in the singular', async () => {
		renderField()

		await pick('a.gif')

		expect(document.body.textContent).toContain('a.gif is not a JPEG, PNG, or WebP image.')
	})

	it('refuses the files past 12 photos, and tells how to add another', async () => {
		renderField()

		await pick(...Array.from({ length: 13 }, (_, index) => `${index + 1}.png`))

		expect(screen.getAllByRole('button', { name: /^Remove photo/ })).toHaveLength(12)

		expect(screen.getByRole('alert').textContent).toBe('13.png goes past 12 photos.')

		expect(document.body.textContent).toContain('12 photos is the most.')
	})
})
