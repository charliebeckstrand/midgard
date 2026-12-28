'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { GridCoverSize } from '../../utilities/collection-settings'
import { useCollectionSettings } from './use-collection-settings'

const SIZES: Readonly<Record<GridCoverSize, string>> = { sm: 'Small', md: 'Medium', lg: 'Large' }

/** The setting of the size of the covers in the list, for the appearance settings. */
export function CoverSizeField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<Field>
			<Label>List cover size</Label>

			<Listbox<GridCoverSize>
				value={settings.coverSize}
				onValueChange={(coverSize) => coverSize && changeSettings({ coverSize })}
				displayValue={(size) => SIZES[size]}
			>
				{(Object.keys(SIZES) as GridCoverSize[]).map((size) => (
					<ListboxOption key={size} value={size}>
						<ListboxLabel>{SIZES[size]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
