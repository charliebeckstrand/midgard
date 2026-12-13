// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ChatActivityEvent } from '../../modules/chat'
import {
	describeActivity,
	describeReply,
	describeTranscript,
} from '../../modules/chat/engine/chat-announcements'
import type { ChatEmbedPart, ChatPart } from '../../modules/chat/engine/chat-content/types'
import type { ChatMessageData } from '../../modules/chat/engine/types'
import { intlEn } from '../../primitives/intl/intl-catalog'

function text(id: string, value: string): ChatPart {
	return { kind: 'text', id, text: value }
}

function embed(id: string, name = 'stops-trend'): ChatEmbedPart {
	return { kind: 'embed', id, name, data: null }
}

const user = (content: string): ChatMessageData => ({ id: 'u1', sender: 'user', content })

const assistant = (content: string | ChatPart[]): ChatMessageData => ({
	id: 'a1',
	sender: 'assistant',
	content,
})

describe('describeReply', () => {
	it('speaks a prose reply as it reads', () => {
		expect(describeReply(intlEn, 'Twelve stops are late.')).toBe('Twelve stops are late.')
	})

	it('speaks a reply of parts through the same projection the bubble draws', () => {
		expect(describeReply(intlEn, [text('t1', 'First block.'), text('t2', 'Second block.')])).toBe(
			'First block.\n\nSecond block.',
		)
	})

	it('counts a view rather than naming it', () => {
		// `stops-trend` addresses a renderer. Speaking it would read a developer's
		// key to a reader who cannot act on it.
		const spoken = describeReply(intlEn, [text('t1', 'Late stops rose.'), embed('e1')])

		expect(spoken).toBe('Late stops rose.\n\n1 embedded view')

		expect(spoken).not.toContain('stops-trend')
	})

	it('counts more than one view in the plural', () => {
		expect(describeReply(intlEn, [text('t1', 'Both are late.'), embed('e1'), embed('e2')])).toBe(
			'Both are late.\n\n2 embedded views',
		)
	})

	it('speaks the count alone for a reply that is a view and nothing else', () => {
		// The projection drops an embed, so this reply reads as an empty string. It
		// still landed, and the reader must be told so.
		expect(describeReply(intlEn, [embed('e1')])).toBe('1 embedded view')
	})

	it('says nothing for a reply that holds nothing', () => {
		expect(describeReply(intlEn, '')).toBe('')
	})
})

describe('describeTranscript', () => {
	it('says a reply started while one is in flight', () => {
		expect(describeTranscript(intlEn, [user('hi'), assistant('')], true)).toBe(
			'Assistant is replying',
		)
	})

	it('says the same thing at every chunk, so the announcer speaks once', () => {
		// The rule the increment rests on. A reply rewrites itself many times a
		// second; the status must not change with it.
		const first = describeTranscript(intlEn, [user('hi'), assistant('Twelve')], true)

		const later = describeTranscript(
			intlEn,
			[user('hi'), assistant('Twelve stops are late.')],
			true,
		)

		expect(first).toBe(later)
	})

	it('speaks the settled reply once streaming ends', () => {
		expect(
			describeTranscript(intlEn, [user('hi'), assistant('Twelve stops are late.')], false),
		).toBe('Twelve stops are late.')
	})

	it('reads an absent streaming flag as settled', () => {
		expect(describeTranscript(intlEn, [user('hi'), assistant('Hello')])).toBe('Hello')
	})

	it('says nothing when the reader’s own message is last', () => {
		// Between the send and the transport opening, the transcript ends on the
		// user's message. The reader wrote it, and re-speaking the reply above it
		// would repeat an announcement they already heard.
		expect(describeTranscript(intlEn, [user('hi'), assistant('Hello'), user('again')], false)).toBe(
			'',
		)
	})

	it('says nothing for an empty transcript', () => {
		expect(describeTranscript(intlEn, [], false)).toBe('')
	})

	it('says that a failed reply failed, after what it landed', () => {
		const failed = (content: string): ChatMessageData => ({ ...assistant(content), failed: true })

		expect(describeTranscript(intlEn, [user('hi'), failed('')], false)).toBe('The reply failed.')

		expect(describeTranscript(intlEn, [user('hi'), failed('Late stops rose')], false)).toBe(
			'Late stops rose\n\nThe reply failed.',
		)
	})
})

/** An activity event of `Builder`, with the overrides. */
function activity(overrides: Partial<ChatActivityEvent> & Pick<ChatActivityEvent, 'id'>) {
	return { actor: 'Builder', text: 'ran the tests', ...overrides } satisfies ChatActivityEvent
}

describe('describeActivity', () => {
	it('speaks the actor, the words of each run, and the status of each event', () => {
		expect(
			describeActivity(intlEn, [
				activity({
					id: 'a',
					text: [
						'changed ',
						{ kind: 'ref', icon: 'file', label: 'alerts.ts' },
						' ',
						{ kind: 'diff', added: 1, removed: 2 },
					],
					status: 'done',
				}),
				activity({
					id: 'b',
					actor: undefined,
					text: ['ran the tests ', { kind: 'result', status: 'failed', label: '3 of 40 failed' }],
					status: 'failed',
				}),
			]),
		).toBe(
			'Builder changed alerts.ts 1 line added, 2 lines removed\n\nDone\n\nran the tests 3 of 40 failed\n\nFailed',
		)
	})

	it('speaks the quote of an event that waits for the reader', () => {
		expect(
			describeActivity(intlEn, [
				activity({
					id: 'a',
					text: 'asks to merge',
					quote: { text: 'Merge now?', decision: 'pending' },
				}),
			]),
		).toBe('Builder asks to merge\n\nMerge now?')
	})
})
