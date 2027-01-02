'use client'

import type { CoverSize } from '../../utilities/collection-settings'
import { SettingField } from './setting-field'
import { useCollectionSettings } from './use-collection-settings'

const SIZES: Readonly<Record<CoverSize, string>> = { sm: 'Small', md: 'Medium', lg: 'Large' }

/** The setting of the size of the pictures in the two views, for the appearance settings. */
export function CoverSizeField() {
	const { settings, changeSettings } = useCollectionSettings()

	return (
		<SettingField
			label="Thumbnail size"
			names={SIZES}
			value={settings.coverSize}
			onValueChange={(coverSize) => changeSettings({ coverSize })}
		/>
	)
}
