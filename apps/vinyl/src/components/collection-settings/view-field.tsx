'use client'

import type { CollectionView } from '../../utilities/collection-settings'
import { SettingField } from './setting-field'
import { useCollectionSettings } from './use-collection-settings'

const VIEWS: Readonly<Record<CollectionView, string>> = { wall: 'Grid', list: 'List' }

/** The setting of the view of the collection, for the appearance settings. */
export function ViewField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<SettingField
			label="View"
			names={VIEWS}
			value={settings.view}
			onValueChange={(view) => changeSettings({ view })}
		/>
	)
}
