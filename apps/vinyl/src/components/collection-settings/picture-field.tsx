'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { RecordPicture } from '../../utilities/collection-settings'
import { useCollectionSettings } from './use-collection-settings'

const PICTURES: Readonly<Record<RecordPicture, string>> = { cover: 'Covers', record: 'Record' }

/** The setting of what the two views show of each record, for the appearance settings. */
export function PictureField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<Field>
			<Label>Show as</Label>

			<Listbox<RecordPicture>
				value={settings.picture}
				onValueChange={(picture) => picture && changeSettings({ picture })}
				displayValue={(picture) => PICTURES[picture]}
			>
				{(Object.keys(PICTURES) as RecordPicture[]).map((picture) => (
					<ListboxOption key={picture} value={picture}>
						<ListboxLabel>{PICTURES[picture]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
