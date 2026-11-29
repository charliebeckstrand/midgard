export const ITEM_SELECTOR = '[role="treeitem"]'

/**
 * The items that roving reaches: each treeitem that is not disabled and is not
 * in a closed group. A disabled row is not focusable, as a disabled tab is not.
 * Under `mount="lazy"` or `"always"`, a closed group holds its items at
 * `display: none`, and a hidden item cannot take focus. Under `mount="active"`,
 * an exiting group is `inert` instead, as each HTML `m` element is while it
 * exits.
 */
export const ROVING_ITEM_SELECTOR = `${ITEM_SELECTOR}:not([data-disabled]):not([data-slot="tree-group"]:not([data-open]) *)`

/** The check box of a checkable row. A click on it toggles the check only. */
export const CHECK_SELECTOR = '[data-slot="tree-item-check"]'
