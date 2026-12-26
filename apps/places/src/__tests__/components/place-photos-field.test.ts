// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement as h } from 'react'
import { UIProvider } from 'ui/providers/ui'
import { describe, expect, it } from 'vitest'
import { FormDrawer } from '../../components/place-form-drawer/form-drawer'
import { PlacePhotosField } from '../../components/place-form-drawer/place-photos-field'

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

function renderField() {
	render(
		h(FormDrawer<{ photos: [] }>, {
			open: true,
			onOpenChange: () => {},
			title: 'Edit place',
			submit: 'Save',
			editing: true,
			formKey: 'a',
			draft: 'user:a',
			defaultValues: { photos: [] },
			validate: undefined,
			onSubmit: async () => undefined,
			children: h(PlacePhotosField, { progress: new Map() }),
		}),
		{ wrapper: UIProvider },
	)
}

describe('PlacePhotosField', () => {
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
