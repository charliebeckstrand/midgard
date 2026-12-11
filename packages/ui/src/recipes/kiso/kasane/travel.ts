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
 * paints over the mark. Without it, when the next item comes after the last
 * item in the DOM, its mark paints over the content of the last item. The item
 * is a child of the group. A box between the two paints over an item that goes
 * under, and takes its hover and its press while the mark travels.
 *
 * `over` is the class of a mark that is a ring outside its item. While the ring
 * travels, it paints over the items that it crosses. Without it, an item after
 * the item of the ring in the DOM paints over the ring.
 *
 * `lift` is the class of an item that is a stacking context and holds a mark
 * of `over`. The stacking context holds the z-index of the mark, so the mark
 * goes over only the content of its own item. While the mark travels, the item
 * goes over the other items, so the mark paints over each item that it
 * crosses. Without it, an item after the item of the mark in the DOM paints
 * over the mark. The item is a child of the group.
 *
 * Layer: kiso · Concern: the stacking of a mark that travels
 */

export const travel = {
	group: 'isolate',
	under: 'isolate has-data-traveling:-z-1',
	over: 'data-traveling:z-1',
	lift: 'has-data-traveling:z-1',
} as const
