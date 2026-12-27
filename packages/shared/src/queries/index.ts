/**
 * This entry holds what the queries of the apps share. `seed` and `seededQuery` give the read of a server page to a
 * client query: the page wraps its read in `seed`, and the query spreads `seededQuery` of it. `PHOTO_REFRESH` is the
 * time between two reads of a list with photos.
 */
export { PHOTO_REFRESH } from './photo-refresh'
export { type Seed, seed, seededQuery } from './seed'
