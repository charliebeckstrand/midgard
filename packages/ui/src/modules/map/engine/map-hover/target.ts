/**
 * What the pointer and the keyboard cursor are on, and the comparisons every
 * reader of that answer makes. The target is one shape for a heterogeneous
 * field: a region by index, an overlay mark by id and stop. The emphasis, the
 * readout, and the cursor therefore never each carry their own idea of what is
 * under the pointer.
 */

/**
 * What the pointer is on: a region by feature index, or an overlay mark by its
 * registered mark id (`MapOverlayEntry.id`). Where the mark has a `group`, that
 * id is not its legend id. The map's hover targets are heterogeneous, where a chart's
 * are one category axis.
 *
 * @internal
 */
export type MapHoverTarget =
	| { kind: 'region'; index: number }
	| {
			kind: 'entry'
			id: string
			/**
			 * Which of the mark's stops, for a mark that draws more than one: a
			 * {@link MapPoints} dot. A singular mark carries `0`, so an entry target
			 * always has a stop and no reader tests for its absence.
			 */
			stop: number
			/**
			 * The index that the mark reports for the stop, on a mark whose stops
			 * regroup: the first point of a {@link MapPoints} dot. A zoom regroups
			 * the dots, so the stop index can name another dot after it.
			 * `targetStop` reads the stop that holds this index now.
			 */
			reported?: number
	  }

/** A hover target on an overlay mark. @internal */
export type MapOverlayTarget = Extract<MapHoverTarget, { kind: 'entry' }>

/**
 * Whether two hover targets name the same stop and hold the same reported
 * index, so a redundant write can bail. @internal
 */
export function sameTarget(a: MapHoverTarget | null, b: MapHoverTarget | null): boolean {
	if (a === b) return true

	if (a === null || b === null || a.kind !== b.kind) return false

	if (a.kind === 'region') return sameMark(a, b)

	const other = b as typeof a

	return sameMark(a, b) && a.stop === other.stop && a.reported === other.reported
}

/**
 * Whether two targets name the same *mark*, ignoring which of its stops. The
 * whole of a plural mark reads as one thing to the emphasis. Pointing one dot
 * of a {@link MapPoints} lights the group, not that dot alone. The group
 * therefore draws under a single wrapper and a single dim class, where two
 * hundred dots would otherwise need two hundred.
 *
 * {@link sameTarget} is this plus the stop, so a third target kind is added
 * here once rather than in two comparisons that must agree.
 *
 * @internal
 */
export function sameMark(a: MapHoverTarget | null, b: MapHoverTarget | null): boolean {
	if (a === b) return true

	if (a === null || b === null || a.kind !== b.kind) return false

	return a.kind === 'region'
		? a.index === (b as { index: number }).index
		: a.id === (b as { id: string }).id
}

/**
 * What holds the emphasis of the map: the pointed mark and the legend.
 *
 * @internal
 */
export type MapPointed = {
	/** The pointed mark, or `null` when the pointer sits on no mark. */
	target: MapHoverTarget | null
	/**
	 * The ids of the overlay marks that the target names: its own mark, or each
	 * set of the shared summary that it is on. Empty for a region and for no
	 * target.
	 */
	marks: readonly string[]
	/** The legend id under emphasis, or `null`. It rides beside the target, so a mark reads one answer from both. */
	emphasis: string | null
}

/**
 * Whether an overlay mark reads dimmed under the shared emphasis, in order:
 *
 * - the pointed mark recedes everything but the marks that it names, so a
 *   shared summary lights each of its sets;
 * - else the legend's focused id dims marks outside its group (`groupId`: an
 *   overlay's own entry id, or the legend id of its group);
 * - else nothing dims.
 *
 * The pointed mark winning over a still-held legend focus mirrors the chart's
 * mark-emphasis resolution.
 *
 * The overlay marks call this. The region layer keeps the complement of the
 * same rule by branch (`MapRegionsLit`), so a change here must reach it.
 *
 * @internal
 */
export function mapMarkDimmed(
	{ target, marks, emphasis }: MapPointed,
	id: string,
	groupId: string,
): boolean {
	// Compared by mark, not by stop: a plural mark draws under one wrapper, so
	// pointing one of its dots must light the whole group rather than dim the rest
	// of itself.
	if (target !== null) return !marks.includes(id)

	return emphasis !== null && emphasis !== groupId
}
