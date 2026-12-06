/**
 * The metrics of the system fonts that the fallback faces of `build.ts` use.
 *
 * The values are a copy of the entries of `@capsizecss/metrics` 4.5.0 (MIT).
 * That package holds the metrics of each font of Google Fonts and of the
 * system fonts, and it is large. The build reads only these three entries, so
 * the package is not a dependency.
 *
 * A system font keeps its metrics from one release to the next. If a font
 * changes, copy its new entry from the package again. A value that is not
 * current only makes the swap from a fallback face to the font move a little
 * more.
 */

import type { FontMetrics } from '@capsizecss/core'

/** Arial, a sans font that macOS, iOS, and Windows install. */
export const arial: FontMetrics = {
	familyName: 'Arial',
	fullName: 'Arial',
	postscriptName: 'ArialMT',
	category: 'sans-serif',
	capHeight: 1467,
	ascent: 1854,
	descent: -434,
	lineGap: 67,
	unitsPerEm: 2048,
	xHeight: 1062,
	xWidthAvg: 913,
	subsets: {
		latin: { xWidthAvg: 913 },
		thai: { xWidthAvg: 1536 },
	},
}

/** Roboto, the sans font that Android installs. */
export const roboto: FontMetrics = {
	familyName: 'Roboto',
	fullName: 'Roboto Regular',
	postscriptName: 'Roboto-Regular',
	category: 'sans-serif',
	capHeight: 1456,
	ascent: 1900,
	descent: -500,
	lineGap: 0,
	unitsPerEm: 2048,
	xHeight: 1082,
	xWidthAvg: 911,
	subsets: {
		latin: { xWidthAvg: 911 },
		thai: { xWidthAvg: 908 },
	},
}

/** Courier New, a mono font that macOS, iOS, and Windows install. */
export const courierNew: FontMetrics = {
	familyName: 'Courier New',
	fullName: 'Courier New',
	postscriptName: 'CourierNewPSMT',
	category: 'monospace',
	capHeight: 1170,
	ascent: 1705,
	descent: -615,
	lineGap: 0,
	unitsPerEm: 2048,
	xHeight: 866,
	xWidthAvg: 1229,
	subsets: {
		latin: { xWidthAvg: 1229 },
		thai: { xWidthAvg: 1229 },
	},
}
