'use client'

import type { GridCoverSize } from '../../utilities/collection-settings'
import { SettingField } from './setting-field'
import { useCollectionSettings } from './use-collection-settings'

const SIZES: Readonly<Record<GridCoverSize, string>> = { sm: 'Small', md: 'Medium', lg: 'Large' }

/** The setting of the size of the covers in the list, for the appearance settings. */
export function CoverSizeField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<SettingField
			label="List cover size"
			names={SIZES}
			value={settings.coverSize}
			onValueChange={(coverSize) => changeSettings({ coverSize })}
		/>
	)
}
