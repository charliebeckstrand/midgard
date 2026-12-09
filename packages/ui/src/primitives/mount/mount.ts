/**
 * Mount policy for a panel that spends part of its life inactive. Examples are
 * the view a cascade isn't showing, a disclosure's closed body, and a wizard
 * step off screen:
 *
 * - `always`: every panel is mounted up front and inactive ones are held
 *   (state preserved, effects paused).
 * - `lazy`: a panel is absent until it first becomes active, then held like
 *   `always`; defers the mount cost of never-visited panels.
 * - `active`: only the active panel is mounted; going inactive unmounts it and
 *   resets its state.
 */
export type Mount = 'always' | 'lazy' | 'active'
