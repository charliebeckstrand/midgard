import { lastInputEvent } from '../../utilities/last-input'

/** The input that each scope used for its last travel. */
const spent = new WeakMap<object, Event>()

/**
 * Whether the last press or key of the reader acted on `group`, so that a
 * mark of `scope` travels. The target of the input must be in the group. A
 * change that the page makes, such as a new route from a search, or a link
 * outside the group, is not an action on the group.
 *
 * Each input moves the marks of a scope one time, so a later change with no
 * new input, such as a step of the history, paints at once. A scroll of the
 * wheel forgets the input (`lastInputEvent`).
 * A press that is still down moves them again, as a drag across the items
 * does. A repeat of a held key does not move them: each repeat changes the
 * item before a travel can end, so the mark paints at once at each item. The
 * first press of the key travels.
 *
 * @internal
 */
export function takeInput(scope: object, group: Element): boolean {
	const { event, held, repeat } = lastInputEvent()

	if (event === null || !(event.target instanceof Node) || !group.contains(event.target)) {
		return false
	}

	if (repeat) return false

	if (spent.get(scope) === event && !held) return false

	spent.set(scope, event)

	return true
}
