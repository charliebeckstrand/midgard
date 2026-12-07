'use client'

import { createLazyModule } from '../../utilities/lazy-module'

/**
 * The module of `HoldButtonHint`, which carries the floating surface, in a
 * chunk of its own. A `HoldButton` loads it when its confirm step first arms.
 * @internal
 */
export const holdButtonHint = createLazyModule(() => import('./hold-button-hint'))
