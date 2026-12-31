'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import type { Atlases } from '../../countries/atlas-loader'
import type { RegionAtlas } from '../../countries/types'

type AtlasChoice = {
	/** The label of the chosen atlas, or `undefined` before the first choice. */
	label: string | undefined
	/** Draws the atlas with a label. */
	onAtlasChange: (label: string) => void
}

const [AtlasChoiceContext, useAtlasChoice] = createContext<AtlasChoice>('NationalAtlas', {
	error: 'useAtlasChoice must be used within <NationalAtlasProvider>',
})

/**
 * Holds the choice of the atlas that the national maps of an election draw. The
 * `AtlasSwitch` is beside the office switch, the search is in the bar under the
 * header, and the map is in the page, so the state lives above all three. It
 * holds only a label: the map and the search each read the shapes from the
 * loader of the country (`ATLAS_LOADERS`), so the shapes stay out of the code of
 * the layout.
 */
export function NationalAtlasProvider({ children }: { children: ReactNode }) {
	const [label, setLabel] = useState<string>()

	return (
		<AtlasChoiceContext value={{ label, onAtlasChange: setLabel }}>{children}</AtlasChoiceContext>
	)
}

/** The label of the chosen atlas, and the way to change it, from {@link NationalAtlasProvider}. */
export { useAtlasChoice }

/** The chosen atlas of a country. It is the first atlas before the first choice. */
export function useNationalAtlas(atlases: Atlases): RegionAtlas {
	const { label } = useAtlasChoice()

	return atlases.find((held) => held.label === label) ?? atlases[0]
}
