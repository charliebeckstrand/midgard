// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { Form, FormDraft, useFormValue } from 'ui/modules/form'
import { UIProvider } from 'ui/providers/ui'
import { beforeEach, describe, expect, it } from 'vitest'
import { positionMatch } from '../../components/place-form-drawer/place-coordinates'
import { useCategoryFill } from '../../components/place-form-drawer/use-category-fill'

/** The tag of each match that a button picks. */
const TAGS = { Cafe: 'cafe', Cinema: 'cinema', Bank: 'bank' }

/** A button for each match, the category of the form, and a button for each choice of the reader. */
function Picks() {
	const fill = useCategoryFill('category', 'filledCategory')

	const { value, setValue } = useFormValue<string>('category')

	return (
		<>
			{Object.entries(TAGS).map(([name, tag]) => (
				<button
					key={name}
					type="button"
					onClick={() =>
						fill({
							id: name,
							label: name,
							raw: { properties: { osm_key: 'amenity', osm_value: tag } },
						})
					}
				>
					{name}
				</button>
			))}

			<button
				type="button"
				onClick={() => fill(positionMatch({ latitude: 45.7184, longitude: -123.9351 }))}
			>
				Coordinates
			</button>

			<button type="button" onClick={() => setValue('nature')}>
				Pick nature
			</button>

			<button type="button" onClick={() => setValue(undefined)}>
				Clear
			</button>

			<output>{value ?? 'none'}</output>
		</>
	)
}

const show = () =>
	render(
		<Form defaultValues={{ category: undefined }}>
			<Picks />
			<FormDraft name="place" />
		</Form>,
		{ wrapper: UIProvider },
	)

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const category = () => screen.getByRole('status').textContent

// Not after each test, because the unmount of the cleanup writes a draft.
beforeEach(() => {
	sessionStorage.clear()
})

describe('useCategoryFill', () => {
	it('replaces the category of an earlier pick, and clears it for a match with none', () => {
		show()

		press('Cafe')

		expect(category()).toBe('food')

		press('Cinema')

		expect(category()).toBe('entertainment')

		press('Bank')

		expect(category()).toBe('none')
	})

	it('leaves the category for coordinates, which can be the same place', () => {
		show()

		press('Cafe')

		press('Coordinates')

		expect(category()).toBe('food')
	})

	it('leaves a category that the reader picked', () => {
		show()

		press('Cafe')

		press('Pick nature')

		press('Cinema')

		expect(category()).toBe('nature')
	})

	it('leaves no edit when the reader clears the filled category', () => {
		const { unmount } = show()

		press('Cafe')

		press('Clear')

		unmount()

		expect(sessionStorage).toHaveLength(0)
	})
})
