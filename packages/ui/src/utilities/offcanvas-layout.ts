import type { Responsive } from './responsive'
import { adaptive } from './responsive'

/**
 * Where an offcanvas layout puts its panel: in a `drawer` that a trigger
 * opens, or `inline` beside the content.
 *
 * @internal
 */
export type OffcanvasLayout = 'drawer' | 'inline'

/**
 * The default layout of an offcanvas panel: a drawer on a compact or a medium
 * viewport, and inline when expanded.
 *
 * A static layout reads it on the server, so it sits in a file with no
 * directive.
 *
 * @internal
 */
export const OFFCANVAS_LAYOUT = adaptive({
	compact: 'drawer',
	expanded: 'inline',
}) satisfies Responsive<OffcanvasLayout>
