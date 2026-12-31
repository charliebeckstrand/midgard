import dynamic from 'next/dynamic'
import type { ReactNode } from 'react'
import type { CountryCode, RegionAtlas } from './types'

/** The atlases of one country. A country whose regions cover the land once has one. */
export type Atlases = readonly [RegionAtlas, ...RegionAtlas[]]

type AtlasProps = { children: (atlases: Atlases) => ReactNode }

/** Each country keeps one set of atlases for all its maps and search icons. */
function withAtlases(atlases: Atlases) {
	return function CountryAtlases({ children }: AtlasProps) {
		return children(atlases)
	}
}

/**
 * Next can preload the atlas when the server renders the map. Leave out
 * `loading` so the App Router adds no local Suspense boundary. A transition
 * then keeps the previous page visible until the new atlas arrives.
 */
export const ATLAS_LOADERS = {
	br: dynamic<AtlasProps>(() =>
		import('./br/atlas').then(({ BR_ATLAS }) => withAtlases([BR_ATLAS])),
	),
	nz: dynamic<AtlasProps>(() =>
		import('./nz/atlas').then(({ NZ_ATLASES }) => withAtlases(NZ_ATLASES)),
	),
	us: dynamic<AtlasProps>(() =>
		import('./us/atlas').then(({ US_ATLAS }) => withAtlases([US_ATLAS])),
	),
} satisfies Record<CountryCode, unknown>
