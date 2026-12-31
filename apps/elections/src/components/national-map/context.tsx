'use client'

import type { ReactNode } from 'react'
import { useState } from 'react'
import { createContext } from 'ui/core'
import type { Atlases } from '../../countries/atlas-loader'
import type { RegionAtlas } from '../../countries/types'

type AtlasChoice = {
	/** The label of the chosen atlas, or `undefined` before the first choice. */
	label: string | undefined
	onAtlasChange: (label: string) => void
}

const [AtlasChoiceContext, useAtlasChoice] = createContext<AtlasChoice>('NationalAtlas', {
	error: 'useNationalAtlas must be used within <NationalAtlasProvider>',
})

/**
 * Holds the choice of the atlas that the national maps of an election draw. The
 * Select of the atlas is in the bar under the header, and the map is in the
 * page, so the state lives above both. It holds only a label: the map and the
 * bar each read the shapes from the loader of the country (`ATLAS_LOADERS`), so
 * the shapes stay out of the code of the layout.
 */
export function NationalAtlasProvider({ children }: { children: ReactNode }) {
	const [label, setLabel] = useState<string>()

	return (
		<AtlasChoiceContext value={{ label, onAtlasChange: setLabel }}>{children}</AtlasChoiceContext>
	)
}

/** The atlas that the national maps draw, and the way to change it. */
export type NationalAtlas = {
	atlas: RegionAtlas
	/** Draws the atlas with a label. */
	onAtlasChange: (label: string) => void
}

/**
 * The chosen atlas of a country, from {@link NationalAtlasProvider}. It is the
 * first atlas before the first choice.
 */
export function useNationalAtlas(atlases: Atlases): NationalAtlas {
	const { label, onAtlasChange } = useAtlasChoice()

	return { atlas: atlases.find((held) => held.label === label) ?? atlases[0], onAtlasChange }
}
