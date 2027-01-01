'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { CollectionView } from '../../utilities/collection-settings'
import { useCollectionSettings } from './use-collection-settings'

const VIEWS: Readonly<Record<CollectionView, string>> = { wall: 'Grid', list: 'List' }

/** The setting of the view of the collection, for the appearance settings. */
export function ViewField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<Field>
			<Label>View</Label>

			<Listbox<CollectionView>
				value={settings.view}
				onValueChange={(view) => view && changeSettings({ view })}
				displayValue={(view) => VIEWS[view]}
			>
				{(Object.keys(VIEWS) as CollectionView[]).map((view) => (
					<ListboxOption key={view} value={view}>
						<ListboxLabel>{VIEWS[view]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
