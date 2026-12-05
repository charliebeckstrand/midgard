/**
 * Kasane travel: the stacking of a `Mark` while it travels (`data-traveling`).
 *
 * A mark travels from the box of the last item to the box of the next item, and
 * it crosses the items between the two. The DOM order of the items then must not
 * decide what paints on top. Each item paints in the same order in each
 * direction of the travel.
 *
 * `group` is the class of the group of the items of `under`. It is a stacking
 * context, so an item that goes under its siblings does not go under the
 * background of an ancestor of the group.
 *
 * `under` is the class of an item whose mark is a fill under the content of the
 * item. The item is a stacking context, so its mark paints under its content.
 * While the mark travels, the item goes under the other items, so their content
 * paints over the mark. Without it, the mark of an item after the last item in
 * the DOM paints over the content of the last item.
 *
 * `over` is the class of a mark that is a ring outside its item. While the ring
 * travels, it paints over the items that it crosses. Without it, an item after
 * the item of the ring in the DOM paints over the ring.
 *
 * Layer: kiso · Concern: the stacking of a mark that travels
 */

export const travel = {
	group: 'isolate',
	under: 'isolate has-data-traveling:-z-1',
	over: 'data-traveling:z-1',
} as const
