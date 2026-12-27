import type { RegionAtlas } from '../types'
import nzElectorates from './electorates.json'

/** The electorates of New Zealand. The Māori electorates cover the same land as the general electorates. */
export const NZ_ATLASES: readonly [RegionAtlas, ...RegionAtlas[]] = [
	{ label: 'General', topology: nzElectorates, object: 'general' },
	{ label: 'Māori', topology: nzElectorates, object: 'maori' },
]
