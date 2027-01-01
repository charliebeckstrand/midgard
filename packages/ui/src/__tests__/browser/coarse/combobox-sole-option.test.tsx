import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
	Combobox,
	ComboboxCreateOption,
	ComboboxLabel,
	ComboboxOption,
	ComboboxOptions,
} from '../../../components/combobox'
import { useComboboxQuery } from '../../../components/combobox/use-combobox-query'
import { allBySlot, renderUI, screen, waitFor } from '../../helpers'

const FRUITS = ['Apple', 'Apricot', 'Banana']

/** The matches of the query, in the rows of `ComboboxOptions` or as plain options. */
function Matches({ rows }: { rows: boolean }) {
	const { deferredQuery } = useComboboxQuery()

	const matches = FRUITS.filter((fruit) => fruit.toLowerCase().includes(deferredQuery))

	const option = (fruit: string) => (
		<ComboboxOption key={fruit} value={fruit}>
			<ComboboxLabel>{fruit}</ComboboxLabel>
		</ComboboxOption>
	)

	return rows ? (
		<ComboboxOptions items={matches} getKey={(fruit) => fruit}>
			{option}
		</ComboboxOptions>
	) : (
		matches.map(option)
	)
}

function Fruits({ rows, create = false }: { rows: boolean; create?: boolean }) {
	const [value, setValue] = useState<string | null>(null)

	return (
		<Combobox aria-label="Fruit" value={value} onValueChange={setValue}>
			<Matches rows={rows} />
			{create && <ComboboxCreateOption taken={FRUITS} />}
		</Combobox>
	)
}

/** Whether each option has a wash, once the list holds `count` options. */
async function washes(count: number): Promise<boolean[]> {
	await waitFor(() => expect(allBySlot(document.body, 'combobox-option')).toHaveLength(count))

	return allBySlot(document.body, 'combobox-option').map(
		(option) => getComputedStyle(option).backgroundColor !== 'rgba(0, 0, 0, 0)',
	)
}

/**
 * On a touch screen, a filter change sets no highlight, and Enter picks the sole
 * option of the list. The wash then shows that option.
 */
describe('the wash of the sole option of a Combobox', () => {
	afterEach(() => document.documentElement.classList.remove('dark'))

	it.each([
		['rows of ComboboxOptions', true, false],
		['rows of ComboboxOptions on a dark page', true, true],
		['plain options', false, false],
	])('marks one match, and none of more, in %s', async (_name, rows, dark) => {
		document.documentElement.classList.toggle('dark', dark)

		renderUI(<Fruits rows={rows} />)

		await userEvent.type(screen.getByRole('combobox'), 'ap')

		expect(await washes(2)).toEqual([false, false])

		await userEvent.type(screen.getByRole('combobox'), 'r')

		expect(await washes(1)).toEqual([true])
	})

	it('marks no match next to a create row', async () => {
		renderUI(<Fruits rows create />)

		await userEvent.type(screen.getByRole('combobox'), 'apr')

		expect(await washes(2)).toEqual([false, false])
	})
})
