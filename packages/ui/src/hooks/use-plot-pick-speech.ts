'use client'

import { useEffect, useRef } from 'react'
import { announce } from '../core/announcer'
import { useIntl } from '../primitives/intl/context'
import { defineMessage } from '../primitives/intl/intl-messages'
import type { IntlShape, TypedMessageDescriptor } from '../primitives/intl/types'

/**
 * The text of a stop that a plot holds selected, such as "Ohio, 12 stores,
 * selected". The keyboard cursor speaks it on a step onto the stop, and after a
 * pick selects the stop. The data table names the row of the stop with it. It
 * takes the `readout` of the stop, or the name of the row.
 *
 * @internal
 */
const plotSelectedMessage: TypedMessageDescriptor<{ readout: string }> = defineMessage<{
	readout: string
}>({
	id: 'ui.plot.selected',
	defaultMessage: '{readout}, selected',
	description:
		'The text of a mark of a chart or a map that the plot holds selected. A screen reader hears it as the keyboard cursor moves onto it or a pick selects it, such as "Ohio, 12 stores, selected". It also names the row of the data table, such as "Ohio, selected".',
})

/**
 * What the keyboard cursor speaks after a pick removes the stop from the
 * selection, such as "Ohio, 12 stores, not selected". It takes the `readout` of
 * the stop.
 *
 * @internal
 */
const plotUnselectedMessage: TypedMessageDescriptor<{ readout: string }> = defineMessage<{
	readout: string
}>({
	id: 'ui.plot.unselected',
	defaultMessage: '{readout}, not selected',
	description:
		'What a screen reader hears after a pick on a chart or a map removes a mark from the selection, such as "Ohio, 12 stores, not selected".',
})

/**
 * The text of a stop, or of a table row, with its selected state: the readout
 * with "selected" where the plot holds the stop selected, else the readout as
 * it is.
 *
 * @param readout - The readout of the stop, or the name of the row.
 * @param selected - Whether the plot holds the stop selected.
 * @internal
 */
export function selectedText(intl: IntlShape, readout: string, selected: boolean): string {
	return selected ? intl.formatMessage(plotSelectedMessage, { readout }) : readout
}

/** The stop of the last pick and its selected state before the pick. @internal */
type Pick = { key: string; was: boolean }

/**
 * Speaks the result of a keyboard pick on a plot. It is the pick half of the
 * plot cursor, shared by the chart and map keyboard cursors beside
 * `usePlotTabStop`.
 *
 * Enter or Space on a plot fires the click callback of the caller. The caller
 * echoes the pick into its selection in its own render, so the change shows in a
 * later render, not in the key handler. The returned `arm` records the stop and
 * its selected state before the pick. When a later render shows a change of that
 * state for the same stop, the hook speaks the new state through the shared
 * polite live region: the readout, which then says "selected", or the readout
 * with "not selected". A pick that the caller does not echo speaks nothing. A
 * cursor that moves off the stop first ends the wait.
 *
 * @param held - A key of the stop under the cursor, or `null` for none.
 * @param selected - Whether the plot holds the stop under the cursor selected.
 * @param describe - The readout of the stop under the cursor, with its selected
 * state, or `null` for none. Called only when the hook speaks.
 * @returns `arm`, which the key handler calls just before it fires the pick.
 * @internal
 */
export function usePlotPickSpeech(
	held: string | null,
	selected: boolean,
	describe: () => string | null,
): () => void {
	const intl = useIntl()

	const pick = useRef<Pick | null>(null)

	useEffect(() => {
		const last = pick.current

		if (last === null) return

		if (held !== last.key) {
			pick.current = null

			return
		}

		if (selected === last.was) return

		pick.current = null

		const readout = describe()

		if (!readout) return

		announce(selected ? readout : intl.formatMessage(plotUnselectedMessage, { readout }))
	})

	return () => {
		pick.current = held === null ? null : { key: held, was: selected }
	}
}
