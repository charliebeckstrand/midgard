'use client'

import { Field, Label } from 'ui/fieldset'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import type { WallPicture } from '../../utilities/collection-settings'
import { useCollectionSettings } from './use-collection-settings'

const PICTURES: Readonly<Record<WallPicture, string>> = { cover: 'Covers', record: 'Record' }

/** The setting of what the wall shows of each record, for the appearance settings. */
export function WallPictureField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<Field>
			<Label>Grid view</Label>

			<Listbox<WallPicture>
				value={settings.wallPicture}
				onValueChange={(wallPicture) => wallPicture && changeSettings({ wallPicture })}
				displayValue={(picture) => PICTURES[picture]}
			>
				{(Object.keys(PICTURES) as WallPicture[]).map((picture) => (
					<ListboxOption key={picture} value={picture}>
						<ListboxLabel>{PICTURES[picture]}</ListboxLabel>
					</ListboxOption>
				))}
			</Listbox>
		</Field>
	)
}
