'use client'

import { useEffect, useRef } from 'react'
import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import type { ChatActivityEvent, ChatActivitySeen } from './engine/chat-activity'
import { activityNews } from './engine/chat-activity'
import { describeActivity } from './engine/chat-announcements'

/**
 * Speaks the news of a live `ChatActivity` through the shared live region,
 * in one polite announcement for each commit. The news is each step that
 * ended and each quote that started to wait for the reader since the last
 * commit (`activityNews`).
 *
 * @remarks
 * The hook baselines at the first commit that has events, so a log that
 * mounts with its history says nothing, and neither does a log whose history
 * loads after the mount. A history can hold many steps that ended, and a
 * reader who opens a log needs none of them read out. A quote that already
 * waits in the history is not read out either: its buttons are in the log,
 * where the reader finds them. It calls `announce` itself and not
 * `useA11yAnnouncements`, because that hook drops a text that equals the last
 * one, and two shards of a run can end with the same line.
 *
 * @param events - The events of the log, in order.
 * @internal
 */
export function useChatActivityNews(events: readonly ChatActivityEvent[]): void {
	const intl = useIntl()

	// Null until the first commit with events, which records the baseline.
	const seen = useRef<ChatActivitySeen | null>(null)

	useEffect(() => {
		if (seen.current === null && events.length === 0) return

		const next = activityNews(seen.current ?? new Map(), events)

		const baseline = seen.current === null

		seen.current = next.seen

		if (baseline || next.news.length === 0) return

		announce(describeActivity(intl, next.news))
	}, [events, intl])
}
