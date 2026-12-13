'use client'

import { useEffect, useRef } from 'react'
import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import type { ChatActivityEvent, ChatActivitySeen } from './engine/chat-activity'
import { activityNews } from './engine/chat-activity'
import { describeActivity } from './engine/chat-announcements'

/**
 * Speaks the news of a live `ChatActivity` through the shared live region:
 * each step that ended since the last commit (`activityNews`), in one polite
 * announcement for each commit.
 *
 * @remarks
 * The hook baselines at the mount, so a log that mounts with its history says
 * nothing, as a transcript does. It calls `announce` itself and not
 * `useA11yAnnouncements`, because that hook drops a text that equals the last
 * one, and two shards of a run can end with the same line.
 *
 * @param events - The events of the log, in order.
 * @internal
 */
export function useChatActivityNews(events: readonly ChatActivityEvent[]): void {
	const intl = useIntl()

	// Null until the first commit, which records the baseline.
	const seen = useRef<ChatActivitySeen | null>(null)

	useEffect(() => {
		const next = activityNews(seen.current ?? new Map(), events)

		const baseline = seen.current === null

		seen.current = next.seen

		if (baseline || next.news.length === 0) return

		announce(describeActivity(intl, next.news))
	}, [events, intl])
}
