/**
 * The time between two reads of a list with photos while its page shows, in
 * milliseconds. The address of a photo holds for at least 45 minutes, and this
 * read gives a new one before that. Give it as the `refetchInterval` of the query.
 */
export const PHOTO_REFRESH = 30 * 60 * 1000
