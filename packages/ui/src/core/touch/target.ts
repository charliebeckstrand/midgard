/**
 * The `touch-target` utility: the hit area of an interactive host, with the
 * WCAG pointer floor. `ui/tailwind.css` loads this plugin with `@plugin`.
 *
 * The utility draws the hit area as the `::before` box of the host. The box is
 * centered on the host and has no paint. It takes pointer events for the host,
 * so a press in it is a press of the host. The floor is 24 px on a fine
 * pointer (WCAG 2.5.8) and 44 px on a coarse pointer (WCAG 2.5.5). For a host
 * at the floor or over it, `max(100%, …)` gives the box of the host, and the
 * floor does nothing.
 *
 * The floor is on the hit area, and never on the box of the host. A floor on
 * the box (`min-w-6 min-h-6`) makes each part that paints the box larger on a
 * host under 24 px: the focus ring, the hover wash, and the affixes. An icon
 * button with no fill is such a host. A small box with a floored hit area
 * keeps the paint of the icon and the padding at each size, and stays
 * compliant. WCAG 2.5.8 measures the area that activates the host, not the
 * painted bounds.
 *
 * The host is the containing block of the box, so it is positioned. The
 * `::before` box comes before the content of the host in the paint order, so
 * a positioned child of the host stays over the hit area. The utility takes
 * the `::before` box of the host, so the host paints nothing in that box.
 *
 * Two small hosts side by side can be nearer than the floor. Their hit areas
 * then overlap, and the later host takes all of the overlap. A container that
 * puts hosts in a row sets `--touch-target-gap-x` to the space between two
 * adjacent hosts. A container that stacks hosts sets `--touch-target-gap-y` in
 * the same way, and a grid or a row that wraps sets both. Each hit area then
 * goes at most half of that space past its host on each side of that axis.
 * Adjacent hit areas meet at the midpoint and do not overlap, and hosts of one
 * size get hit areas of one size. An axis with no property keeps the floor.
 * When the space is the gap of the container, a touch gap utility writes the
 * gap and the property from one stop (`touch-gap-y-0.5`, `core/touch/gap.ts`),
 * and a stepped gap takes its ramp in `dan.gap.touch`.
 *
 * The properties inherit, so they cap each hit area in the container, the
 * controls of a nested input included. A value under the real space is safe,
 * because it only makes the hit areas smaller.
 *
 * The floor caps the growth, so a host at the floor or over it keeps its own
 * box, and the gap to its neighbor is dead space. A row of hosts that a
 * pointer moves along, such as the buttons of a `Toolbar`, sets
 * `--touch-target-tile-x` to `1` (`narabi.touch.tile.x`). A stack sets
 * `--touch-target-tile-y` in the same way. On that axis, each hit area then
 * fills half of the gap on each side at each host size, and the hit areas tile
 * the row. The hosts keep their space, and each point between two hosts
 * activates the nearer host, as a point between two tabs does. The gap
 * property of the axis sets the length, so an axis with no gap property does
 * not grow.
 *
 * `__tests__/browser/geometry/touch-target-geometry.test.tsx` measures the
 * 24 px area in Chromium on a fine pointer, and the split between two adjacent
 * hosts on each axis. `__tests__/browser/coarse/touch-target.test.tsx`
 * measures the 44 px floor. Axe cannot stand in for these tests, because its
 * target-size rule measures the border box of the host and never sees the hit
 * area.
 */

import type { PluginCreator } from 'tailwindcss/plugin'
import { COARSE, FLOOR } from './floor'

/** The fine floor: WCAG 2.5.8. */
const FINE = '1.5rem'

/**
 * The length of the hit area on one axis. It takes the smaller of the floor
 * and the host size plus the gap to a neighbor. On an axis whose tile property
 * is `1`, it takes the host size plus the gap when that is larger.
 */
function reach(axis: 'x' | 'y'): string {
	const gap = `--touch-target-gap-${axis}`

	const tile = `--touch-target-tile-${axis}`

	return `max(100% + var(${gap}, 0px) * var(${tile}, 0), min(var(--touch-target-floor), 100% + var(${gap}, var(--touch-target-floor))))`
}

/**
 * The plugin handler. Tailwind reads a named `handler` export as a plugin, so
 * the module needs no default export.
 */
export const handler: PluginCreator = ({ addUtilities }) => {
	addUtilities({
		'.touch-target': {
			'&::before': {
				content: "''",
				position: 'absolute',
				left: '50%',
				top: '50%',
				translate: '-50% -50%',
				'pointer-events': 'auto',
				'--touch-target-floor': FINE,
				width: reach('x'),
				height: reach('y'),
				[COARSE]: {
					'--touch-target-floor': FLOOR,
				},
			},
		},
	})
}
