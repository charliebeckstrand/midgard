import senate from './senate.json'

/** The two Senate IDs in the US search for November 3, 2026. */
export const SENATE_SPECIALS = new Set([
	senate.region_results.fl.election_id,
	senate.region_results.oh.election_id,
])
