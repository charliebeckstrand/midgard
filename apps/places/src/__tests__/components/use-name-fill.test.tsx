// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { Input } from 'ui/input'
import { Form, FormDraft } from 'ui/modules/form'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNameFill } from '../../components/place-form-drawer/use-name-fill'

/** A button for each match, which picks it as the search field does. */
function Picks() {
	const fill = useNameFill()

	return ['First', 'Second'].map((name) => (
		<button key={name} type="button" onClick={() => fill({ id: name, label: name, name })}>
			{name}
		</button>
	))
}

const show = () =>
	render(
		<Form defaultValues={{ name: '' }}>
			<Input name="name" aria-label="Name" />
			<Picks />
			<FormDraft name="place" />
		</Form>,
		{ wrapper: UIProvider },
	)

const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const nameField = () => screen.getByLabelText<HTMLInputElement>('Name')

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()
})

describe('useNameFill', () => {
	it('replaces the name of an earlier pick', () => {
		show()

		pick('First')

		pick('Second')

		expect(nameField()).toHaveValue('Second')
	})

	it('leaves a name that the reader typed', () => {
		show()

		pick('First')

		fireEvent.change(nameField(), { target: { value: 'My cafe' } })

		pick('Second')

		expect(nameField()).toHaveValue('My cafe')
	})

	it('leaves no edit when the reader clears the filled name', () => {
		const { unmount } = show()

		pick('First')

		fireEvent.change(nameField(), { target: { value: '' } })

		unmount()

		expect(sessionStorage).toHaveLength(0)
	})

	it('replaces the name of a pick that the draft put back', () => {
		const { unmount } = show()

		pick('First')

		unmount()

		show()

		expect(nameField()).toHaveValue('First')

		pick('Second')

		expect(nameField()).toHaveValue('Second')
	})
})
