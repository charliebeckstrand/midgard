'use client'

import { useEffect, useState } from 'react'
import type { HighlightLeaf } from './context'
import type { HighlightSpeech } from './highlight-speech'
import type { HighlightRange } from './highlight-words'

/**
 * The words that `speech` speaks, among the words of `order`, or `null`
 * without a speech.
 *
 * @remarks The hook gives the speech the text of each leaf in reading order,
 * and reads the spoken words after each `word` event. It stops the speech when
 * the `Highlight` unmounts or takes another speech, so the voice does not go on
 * after the text leaves the page.
 * @internal
 */
export function useHighlightSpoken(
	speech: HighlightSpeech | undefined,
	order: readonly HighlightLeaf[],
): HighlightRange | null {
	const [spoken, setSpoken] = useState<HighlightRange | null>(null)

	useEffect(() => {
		speech?.setParts(order.map(({ text, spans }) => ({ text, spans })))
	}, [speech, order])

	useEffect(() => {
		if (!speech) {
			setSpoken(null)

			return
		}

		const read = () => setSpoken(speech.spoken)

		read()

		speech.addEventListener('word', read)

		return () => {
			speech.removeEventListener('word', read)

			speech.detach()
		}
	}, [speech])

	return spoken
}
