import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'ratio',
	tabs: ['Plat', 'Point', 'Marker', 'Route', 'Geofence', 'County', 'World'],
	playground: { omit: ['animate', 'binning'] },
	examples: ['select-a-state', 'select-several-states', 'split-time-zones', 'quantile-bins'],
} satisfies PageSource
