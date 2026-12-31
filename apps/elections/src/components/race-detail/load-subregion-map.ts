/**
 * Loads the chunk of the subregion map. The map module is a large part of the
 * code. A race card can start the download before the Drawer shows the race.
 */
export const loadSubregionMap = () => import('./subregion-map')
