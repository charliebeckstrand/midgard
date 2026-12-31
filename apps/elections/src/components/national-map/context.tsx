'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import { COUNTRY_ATLASES } from '../../countries/atlases'
import type { CountryCode, RegionAtlas } from '../../countries/types'

/** The atlas that the national maps of an election draw, and the way to change it. */
export type NationalAtlas = {
	/** The atlases of the country. A country whose regions cover the land once has one. */
	atlases: readonly RegionAtlas[]
	atlas: RegionAtlas
	/** Draws the atlas with a label. */
	onAtlasChange: (label: string) => void
}

const [NationalAtlasContext, useNationalAtlas] = createContext<NationalAtlas>('NationalAtlas', {
	error: 'useNationalAtlas must be used within <NationalAtlasProvider>',
})

/**
 * Holds the atlas that the national maps of an election draw. The Select of the
 * atlas is in the bar under the header, and the map is in the page, so the state
 * lives above both.
 */
export function NationalAtlasProvider({
	country,
	children,
}: {
	country: CountryCode
	children: ReactNode
}) {
	const atlases = COUNTRY_ATLASES[country]

	const [label, setLabel] = useState(atlases[0].label)

	const atlas = atlases.find((held) => held.label === label) ?? atlases[0]

	return (
		<NationalAtlasContext value={{ atlases, atlas, onAtlasChange: setLabel }}>
			{children}
		</NationalAtlasContext>
	)
}

/** The atlas of the national maps of the election, from {@link NationalAtlasProvider}. */
export { useNationalAtlas }
