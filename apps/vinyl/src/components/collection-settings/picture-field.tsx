'use client'

import type { RecordPicture } from '../../utilities/collection-settings'
import { SettingField } from './setting-field'
import { useCollectionSettings } from './use-collection-settings'

const PICTURES: Readonly<Record<RecordPicture, string>> = { cover: 'Covers', record: 'Record' }

/** The setting of what the two views show of each record, for the appearance settings. */
export function PictureField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<SettingField
			label="Thumbnail"
			names={PICTURES}
			value={settings.picture}
			onValueChange={(picture) => changeSettings({ picture })}
		/>
	)
}
