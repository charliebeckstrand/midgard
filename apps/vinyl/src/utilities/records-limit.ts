/**
 * The most records that one request moves or removes. Discogs takes one record
 * in each request and 60 requests in a minute, so a longer list would wait past
 * the time that a request of the browser can take.
 */
export const RECORDS_LIMIT = 10
