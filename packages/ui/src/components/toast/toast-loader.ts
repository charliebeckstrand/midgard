'use client'

import { createLazyModule } from '../../utilities/lazy-module'

/**
 * The module of the viewport. The host loads it in idle time after the
 * hydration. Thus the app does not load the viewport before it hydrates, and
 * the first toast does not wait for it.
 * @internal
 */
export const toastModule = createLazyModule(() => import('./toast'))
