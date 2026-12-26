/**
 * Loads the chunk of the subregion map. The map module is a large part of the
 * code, so the Drawer loads it in a chunk of its own, and a page with no
 * region map does not load it.
 */
export const loadSubregionMap = () => import('./subregion-map')
