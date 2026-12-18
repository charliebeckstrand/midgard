'use client'

import { createLazyModule } from '../../utilities/lazy-module'

/**
 * The module of the dialog. The host loads it in idle time after the
 * hydration. Thus the app does not load the dialog before it hydrates, and the
 * first question does not wait for it.
 * @internal
 */
export const confirmModule = createLazyModule(() => import('./confirm'))
