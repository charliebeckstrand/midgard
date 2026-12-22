// The build renders each page with no address, so its HTML has each field of a
// playground at its start. The address of a page can hold picks
// (`example/example-playground-search.ts`), which only a request knows. Thus
// the docs server renders a page again for a request with picks
// (`scripts/docs/picks.ts`), and the first paint shows them. The marks of this
// file connect the server, the markup, and the hydration.

/**
 * The class of the root element of a page that the docs server rendered with
 * the picks of its address. The hydration render of such a page reads the
 * address, and the hydration render of any other page does not
 * (`use-rendered-search.ts`).
 */
export const PICKS_CLASS = 'docs-picks'

/** The attribute that holds the names of the fields of a playground, with a space between two names. */
export const FIELDS_ATTRIBUTE = 'data-docs-fields'
