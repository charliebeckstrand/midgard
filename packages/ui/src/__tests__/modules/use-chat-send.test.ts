import { act, render, renderHook, waitFor } from '@testing-library/react'
import { createElement, useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type {
	ChatActionPart,
	ChatAgUiEvent,
	ChatCitation,
	ChatMessageData,
	ChatPart,
	ChatSend,
	ChatToolPart,
	ChatTransport,
} from '../../modules/chat'
import { fromAgUiEvents, toAgUiToolMessage, useChatSend } from '../../modules/chat'
import { deferred } from '../helpers'

/** A transport that yields the given chunks in order: cumulative prose, or blocks. */
function makeStream(...chunks: (string | ChatPart[])[]): ChatTransport {
	return () =>
		(async function* () {
			for (const chunk of chunks) yield chunk
		})()
}

/** A transport that yields the given chunks in order, and then throws. */
function streamThenFail(...chunks: (string | ChatPart[])[]): ChatTransport {
	return () =>
		(async function* () {
			for (const chunk of chunks) yield chunk

			throw new Error('gateway down')
		})()
}

/**
 * A transport that yields `before`, waits for `gate`, and then yields `after`.
 * Each call to the transport makes a new stream on the same gate.
 */
function gatedStream(before: (string | ChatPart[])[], after: (string | ChatPart[])[]) {
	const gate = deferred()

	const transport = vi.fn<ChatTransport>(() =>
		(async function* () {
			for (const chunk of before) yield chunk

			await gate.promise

			for (const chunk of after) yield chunk
		})(),
	)

	/** The signal of the last call to the transport. */
	const signal = () => transport.mock.lastCall?.[1]

	return { transport, gate, signal }
}

/** A stream that fails before its first chunk. */
function failingStream(message: string): AsyncIterable<string> {
	return {
		[Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error(message)) }),
	}
}

describe('useChatSend', () => {
	it('keeps the id a seed message carries, so a reload does not re-key the transcript', () => {
		// The persisted id is what a React key, an `edit` call, and a part's
		// address all name. Minting a fresh one here would break every target
		// written before the reload.
		const { result } = renderHook(() =>
			useChatSend({
				transport: makeStream('ok'),
				defaultMessages: [
					{ id: 'server-1', sender: 'user', content: 'seed' },
					{ id: 'server-2', sender: 'assistant', content: 'reply' },
				],
			}),
		)

		expect(result.current.messages.map((message) => message.id)).toEqual(['server-1', 'server-2'])
	})

	it('assigns an id only to the seed message that carries none', () => {
		const { result } = renderHook(() =>
			useChatSend({
				transport: makeStream('ok'),
				defaultMessages: [
					{ id: 'server-1', sender: 'user', content: 'seed' },
					{ sender: 'assistant', content: 'reply' },
				],
			}),
		)

		expect(result.current.messages[0]?.id).toBe('server-1')

		expect(result.current.messages[1]?.id).toBeTypeOf('string')

		expect(result.current.messages[1]?.id).not.toBe('server-1')
	})

	// A row action lists `retry` or `edit` as a dependency, so a new identity on
	// each streamed chunk would render every row of the transcript again.
	it('keeps one identity for retry and edit while a reply streams', async () => {
		const { result } = renderHook(() => useChatSend({ transport: makeStream('Late', ' stops') }))

		const { retry, edit } = result.current

		await act(() => result.current.send('Where are the late stops?'))

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.retry).toBe(retry)

		expect(result.current.edit).toBe(edit)
	})

	it('warns once when two seed messages share an id, and leaves the transcript as it got it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { result, rerender } = renderHook(() =>
			useChatSend({
				transport: makeStream('ok'),
				defaultMessages: [
					{ id: 'server-1', sender: 'user', content: 'hi' },
					{ id: 'server-1', sender: 'assistant', content: 'hello' },
				],
			}),
		)

		rerender()

		expect(warn).toHaveBeenCalledTimes(1)

		expect(warn.mock.calls[0]?.[0]).toContain('"server-1"')

		// The hook reports rather than repairs: a minted replacement would discard
		// the id a store persisted.
		expect(result.current.messages.map((message) => message.id)).toEqual(['server-1', 'server-1'])
	})

	it('stays quiet when every seed message names itself', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		renderHook(() =>
			useChatSend({
				transport: makeStream('ok'),
				defaultMessages: [
					{ id: 'server-1', sender: 'user', content: 'hi' },
					{ sender: 'assistant', content: 'hello' },
				],
			}),
		)

		expect(warn).not.toHaveBeenCalled()
	})

	it('edits a seed message by the id it was persisted under', async () => {
		// The end the fix exists for: a target written before a reload still
		// reaches its message after one.
		const transport = vi.fn(makeStream('x'))

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [{ id: 'server-1', sender: 'user', content: 'seed' }],
			}),
		)

		await act(async () => {
			await result.current.edit('server-1', 'edited')
		})

		expect(transport).toHaveBeenCalledWith('edited', expect.anything(), expect.anything())

		// The edit is a new message beside the persisted one, which stays as a branch.
		const edited = result.current.messages[0]?.id as string

		expect(result.current.messages[0]).toMatchObject({ content: 'edited' })

		expect(result.current.branches[edited]).toEqual({ index: 1, ids: ['server-1', edited] })
	})

	it('gives each message an id on an origin with no crypto.randomUUID', async () => {
		// A plain-HTTP origin, such as a LAN address, is not a secure context, and
		// `crypto.randomUUID` is not there. `crypto.getRandomValues` is.
		vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })

		const { result } = renderHook(() =>
			useChatSend({
				transport: makeStream('Hello'),
				defaultMessages: [{ sender: 'assistant', content: 'Welcome' }],
			}),
		)

		await act(async () => {
			await result.current.send('hi')
		})

		const ids = result.current.messages.map((message) => message.id)

		expect(ids).toHaveLength(3)

		for (const id of ids) expect(id).toBeTypeOf('string')

		expect(new Set(ids).size).toBe(3)
	})

	it('appends the user message and streams the assistant reply, keeping the last snapshot', async () => {
		// The compatibility claim. A transport written before parts existed yields
		// strings, and the reply it builds stays a string.
		const onSent = vi.fn()

		const { result } = renderHook(() =>
			useChatSend({ transport: makeStream('Hel', 'Hello'), onSent }),
		)

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: 'hi' })

		expect(result.current.messages[1]).toMatchObject({ sender: 'assistant', content: 'Hello' })

		expect(result.current.streaming).toBe(false)

		expect(onSent).toHaveBeenCalledWith('hi')
	})

	it('trims input and no-ops on empty content', async () => {
		const transport = vi.fn(makeStream('x'))

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('   ')
		})

		expect(transport).not.toHaveBeenCalled()

		expect(result.current.messages).toHaveLength(0)
	})

	it('keeps the user message and marks the empty reply failed on failure', async () => {
		const onError = vi.fn()

		const onSent = vi.fn()

		// Fails before the first chunk, so the reply holds nothing.
		const transport: ChatTransport = () => failingStream('boom')

		const { result } = renderHook(() => useChatSend({ transport, onError, onSent }))

		await act(async () => {
			await result.current.send('hi')
		})

		expect(onError).toHaveBeenCalled()

		expect(onSent).not.toHaveBeenCalled()

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: 'hi' })

		expect(result.current.messages[1]).toMatchObject({
			sender: 'assistant',
			content: '',
			failed: true,
		})

		expect(result.current.streaming).toBe(false)
	})

	it('adds a failed reply when the transport throws before its stream opens', async () => {
		const transport: ChatTransport = () => Promise.reject(new Error('offline'))

		const { result } = renderHook(() => useChatSend({ transport, onError: () => {} }))

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[1]).toMatchObject({ sender: 'assistant', failed: true })
	})

	it('retry regenerates the reply to the last user message, and keeps the old reply as a branch', async () => {
		const transports = [makeStream('first reply'), makeStream('second reply')]

		let call = 0

		const transport: ChatTransport = (content, signal, message) =>
			transports[call++]?.(content, signal, message) ?? makeStream()(content, signal, message)

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages[1]).toMatchObject({ content: 'first reply' })

		await act(async () => {
			await result.current.retry()
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: 'hi' })

		expect(result.current.messages[1]).toMatchObject({
			sender: 'assistant',
			content: 'second reply',
		})

		const [first, second] = Object.values(result.current.branches)[0]?.ids ?? []

		expect(result.current.branches).toEqual({
			[second as string]: { index: 1, ids: [first, second] },
		})

		act(() => {
			result.current.showBranch(first as string)
		})

		expect(result.current.messages[1]).toMatchObject({ content: 'first reply' })

		expect(result.current.branches[first as string]).toEqual({ index: 0, ids: [first, second] })
	})

	it('retry shows the old reply again when it stops before the first chunk', async () => {
		const { transport, gate } = gatedStream([], ['late'])

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [
					{ id: 'u1', sender: 'user', content: 'hi' },
					{ id: 'r1', sender: 'assistant', content: 'first reply' },
				],
			}),
		)

		let retrying!: Promise<void>

		act(() => {
			retrying = result.current.retry()
		})

		// The old reply hides while the new one waits for its stream.
		expect(result.current.messages).toEqual([expect.objectContaining({ id: 'u1' })])

		await waitFor(() => expect(result.current.messages).toHaveLength(2))

		act(() => {
			result.current.stop()
		})

		gate.resolve()

		await act(async () => {
			await retrying
		})

		expect(result.current.messages.map((message) => message.id)).toEqual(['u1', 'r1'])

		expect(result.current.branches).toEqual({})
	})

	it('retry replaces the failed reply of a failed send', async () => {
		let call = 0

		const transport: ChatTransport = (content, signal, message) => {
			call += 1

			// The first send fails before its first chunk.
			if (call === 1) return failingStream('boom')

			return makeStream('recovered')(content, signal, message)
		}

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages[1]).toMatchObject({ failed: true })

		await act(async () => {
			await result.current.retry()
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[1]).toMatchObject({ sender: 'assistant', content: 'recovered' })

		expect(result.current.messages[1]?.failed).toBeUndefined()
	})

	it('retry no-ops with no user message in the transcript', async () => {
		const transport = vi.fn(makeStream('x'))

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.retry()
		})

		expect(transport).not.toHaveBeenCalled()

		expect(result.current.messages).toHaveLength(0)
	})

	it('edit sends new content as a branch beside the user message, and keeps the old turns', async () => {
		const transports = [makeStream('first reply'), makeStream('second reply')]

		let call = 0

		const transport: ChatTransport = (content, signal, message) =>
			transports[call++]?.(content, signal, message) ?? makeStream()(content, signal, message)

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('hi')
		})

		const userId = result.current.messages[0]?.id as string

		await act(async () => {
			await result.current.edit(userId, 'edited message')
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: 'edited message' })

		expect(result.current.messages[1]).toMatchObject({
			sender: 'assistant',
			content: 'second reply',
		})

		const editedId = result.current.messages[0]?.id as string

		expect(editedId).not.toBe(userId)

		expect(result.current.branches).toEqual({ [editedId]: { index: 1, ids: [userId, editedId] } })

		act(() => {
			result.current.showBranch(userId)
		})

		expect(result.current.messages).toMatchObject([{ content: 'hi' }, { content: 'first reply' }])
	})

	it('keeps one branches object across streamed chunks', async () => {
		const { transport, gate } = gatedStream(['Late'], ['Late stops rose'])

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [
					{ id: 'u1', sender: 'user', content: 'hi' },
					{ id: 'r1', sender: 'assistant', content: 'first reply' },
				],
			}),
		)

		let retrying!: Promise<void>

		act(() => {
			retrying = result.current.retry()
		})

		await waitFor(() => expect(result.current.messages.at(-1)?.content).toBe('Late'))

		const branches = result.current.branches

		gate.resolve()

		await act(async () => {
			await retrying
		})

		expect(result.current.messages.at(-1)?.content).toBe('Late stops rose')

		expect(result.current.branches).toBe(branches)
	})

	it('showBranch no-ops while a send is in flight', async () => {
		const { transport, gate } = gatedStream(['Late'], ['Late stops rose'])

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [
					{ id: 'u1', sender: 'user', content: 'hi' },
					{ id: 'r1', sender: 'assistant', content: 'first reply' },
				],
			}),
		)

		let retrying!: Promise<void>

		act(() => {
			retrying = result.current.retry()
		})

		await waitFor(() => expect(result.current.messages.at(-1)?.content).toBe('Late'))

		act(() => {
			result.current.showBranch('r1')
		})

		// The reply that streams stays on the shown path.
		expect(result.current.messages.at(-1)?.content).toBe('Late')

		gate.resolve()

		await act(async () => {
			await retrying
		})
	})

	it('setMessages replaces the transcript and its branches, and gives each message an id', async () => {
		const transports = [makeStream('first reply'), makeStream('second reply')]

		let call = 0

		const transport: ChatTransport = (content, signal, message) =>
			transports[call++]?.(content, signal, message) ?? makeStream()(content, signal, message)

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('hi')
		})

		await act(async () => {
			await result.current.retry()
		})

		act(() => {
			result.current.setMessages((prev) => [...prev, { sender: 'system', content: 'Saved.' }])
		})

		expect(result.current.messages).toHaveLength(3)

		expect(result.current.messages[2]?.id).toEqual(expect.any(String))

		expect(result.current.branches).toEqual({})
	})

	it('edit no-ops for an unknown id, a non-user message, or empty content', async () => {
		const transport = vi.fn(makeStream('x'))

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [
					{ sender: 'user', content: 'hi' },
					{ sender: 'assistant', content: 'hello' },
				],
			}),
		)

		const userId = result.current.messages[0]?.id as string

		const assistantId = result.current.messages[1]?.id as string

		await act(async () => {
			await result.current.edit('unknown-id', 'x')
		})

		await act(async () => {
			await result.current.edit(assistantId, 'x')
		})

		await act(async () => {
			await result.current.edit(userId, '   ')
		})

		expect(transport).not.toHaveBeenCalled()

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ content: 'hi' })
	})

	it('send/retry/edit no-op while a send is already in flight', async () => {
		const { transport, gate } = gatedStream([], ['reply'])

		const { result } = renderHook(() => useChatSend({ transport }))

		let firstSend!: Promise<void>

		act(() => {
			firstSend = result.current.send('hi')
		})

		expect(result.current.streaming).toBe(true)

		const userId = result.current.messages[0]?.id as string

		await act(async () => {
			await result.current.send('again')
		})

		await act(async () => {
			await result.current.retry()
		})

		await act(async () => {
			await result.current.edit(userId, 'edited')
		})

		// Only the original send reached the transport; retry/edit/the second
		// send all no-opped while it was still in flight.
		expect(transport).toHaveBeenCalledExactlyOnceWith('hi', expect.any(AbortSignal), {
			parts: [{ kind: 'text', id: 'text', text: 'hi' }],
		})

		expect(result.current.messages[0]).toMatchObject({ content: 'hi' })

		gate.resolve()

		await act(async () => {
			await firstSend
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[0]).toMatchObject({ content: 'hi' })

		expect(result.current.messages[1]).toMatchObject({ sender: 'assistant', content: 'reply' })
	})

	it('stop aborts the in-flight send, keeping the last snapshot and skipping onError/onSent', async () => {
		const onError = vi.fn()

		const onSent = vi.fn()

		const { transport, gate, signal } = gatedStream(['first'], ['second'])

		const { result } = renderHook(() => useChatSend({ transport, onError, onSent }))

		let sendPromise!: Promise<void>

		act(() => {
			sendPromise = result.current.send('hi')
		})

		await waitFor(() => expect(result.current.messages[1]).toMatchObject({ content: 'first' }))

		act(() => {
			result.current.stop()
		})

		expect(signal()?.aborted).toBe(true)

		gate.resolve()

		await act(async () => {
			await sendPromise
		})

		// The second snapshot arrived after the stop, so it's dropped; the bubble
		// stays at the last snapshot applied before the abort.
		expect(result.current.messages[1]).toMatchObject({ content: 'first' })

		expect(result.current.streaming).toBe(false)

		expect(onError).not.toHaveBeenCalled()

		expect(onSent).not.toHaveBeenCalled()
	})

	it('sends once when two sends land before the next render', async () => {
		const { transport, gate } = gatedStream([], ['reply'])

		const { result } = renderHook(() => useChatSend({ transport }))

		let first!: Promise<void>

		act(() => {
			first = result.current.send('a')

			void result.current.send('b')
		})

		gate.resolve()

		await act(async () => {
			await first
		})

		expect(transport).toHaveBeenCalledExactlyOnceWith('a', expect.any(AbortSignal), {
			parts: [{ kind: 'text', id: 'text', text: 'a' }],
		})
	})

	it('aborts the in-flight reply on unmount', async () => {
		const { transport, gate, signal } = gatedStream(['first'], ['second'])

		const onSent = vi.fn()

		const { result, unmount } = renderHook(() => useChatSend({ transport, onSent }))

		let sendPromise!: Promise<void>

		act(() => {
			sendPromise = result.current.send('hi')
		})

		await waitFor(() => expect(result.current.messages[1]).toMatchObject({ content: 'first' }))

		unmount()

		expect(signal()?.aborted).toBe(true)

		gate.resolve()

		await sendPromise

		expect(onSent).not.toHaveBeenCalled()
	})

	it('stop before the first chunk leaves no empty reply', async () => {
		const { transport, gate } = gatedStream([], ['late'])

		const { result } = renderHook(() => useChatSend({ transport }))

		let sendPromise!: Promise<void>

		act(() => {
			sendPromise = result.current.send('hi')
		})

		await waitFor(() => expect(result.current.messages).toHaveLength(2))

		act(() => {
			result.current.stop()
		})

		gate.resolve()

		await act(async () => {
			await sendPromise
		})

		expect(result.current.messages).toEqual([expect.objectContaining({ sender: 'user' })])
	})

	it('stop ends the send at once when the transport ignores the signal', async () => {
		// The stream waits for its next chunk and does not read the signal.
		const { transport, gate } = gatedStream(['first'], ['second'])

		const { result } = renderHook(() => useChatSend({ transport }))

		let sendPromise!: Promise<void>

		act(() => {
			sendPromise = result.current.send('hi')
		})

		await waitFor(() => expect(result.current.messages[1]).toMatchObject({ content: 'first' }))

		act(() => {
			result.current.stop()
		})

		await act(async () => {
			await sendPromise
		})

		expect(result.current.streaming).toBe(false)

		expect(result.current.messages[1]).toMatchObject({ content: 'first' })

		// The stop frees the composer for the next send.
		await act(async () => {
			const next = result.current.send('again')

			gate.resolve()

			await next
		})

		expect(result.current.messages.map((message) => message.content)).toEqual([
			'hi',
			'first',
			'again',
			'second',
		])
	})

	it('stop ends the send at once while the transport has not given its stream', async () => {
		const gate = deferred()

		const transport: ChatTransport = async () => {
			await gate.promise

			return makeStream('late')('', new AbortController().signal, { parts: [] })
		}

		const { result } = renderHook(() => useChatSend({ transport }))

		let sendPromise!: Promise<void>

		act(() => {
			sendPromise = result.current.send('hi')
		})

		act(() => {
			result.current.stop()
		})

		await act(async () => {
			await sendPromise
		})

		expect(result.current.streaming).toBe(false)

		expect(result.current.messages).toHaveLength(1)

		gate.resolve()
	})

	it('starts a send in the same handler as the stop, after the reply that stopped', async () => {
		const { transport, gate } = gatedStream(['first'], ['second'])

		const { result } = renderHook(() => useChatSend({ transport }))

		act(() => {
			void result.current.send('one')
		})

		await waitFor(() => expect(result.current.messages[1]).toMatchObject({ content: 'first' }))

		let second!: Promise<void>

		act(() => {
			result.current.stop()

			second = result.current.send('two')
		})

		// The old stream ends now, and must not end the send that took its place.
		await waitFor(() => expect(result.current.messages).toHaveLength(4))

		expect(result.current.streaming).toBe(true)

		gate.resolve()

		await act(() => second)

		expect(result.current.messages.map((message) => message.content)).toEqual([
			'one',
			'first',
			'two',
			'second',
		])

		expect(result.current.streaming).toBe(false)
	})

	it('opens no reply when the stop comes in the turn that gives the stream', async () => {
		const given = deferred<AsyncIterable<string>>()

		const { result } = renderHook(() => useChatSend({ transport: () => given.promise }))

		let sending!: Promise<void>

		act(() => {
			sending = result.current.send('hi')
		})

		await act(async () => {
			given.resolve(failingStream('late'))

			// The stream wins the race of the send, and the stop comes before the send reads it.
			await given.promise

			result.current.stop()

			await sending
		})

		expect(result.current.messages).toEqual([expect.objectContaining({ sender: 'user' })])
	})

	it('keeps a complete reply when onSent throws', async () => {
		const onError = vi.fn()

		const { result } = renderHook(() =>
			useChatSend({
				transport: makeStream('Done.'),
				onError,
				onSent: () => {
					throw new Error('analytics')
				},
			}),
		)

		await act(async () => {
			// The error of the callback goes to the caller of the send.
			await expect(result.current.send('hi')).rejects.toThrow('analytics')
		})

		expect(result.current.messages[1]).toMatchObject({ content: 'Done.' })

		expect(result.current.messages[1]?.failed).toBeUndefined()

		expect(onError).not.toHaveBeenCalled()

		expect(result.current.streaming).toBe(false)
	})

	it('stops the send when setMessages clears the transcript before the stream opens', async () => {
		const given = deferred<AsyncIterable<string>>()

		const onError = vi.fn()

		const transport = vi.fn<ChatTransport>(() => given.promise)

		const { result } = renderHook(() => useChatSend({ transport, onError }))

		let sending!: Promise<void>

		act(() => {
			sending = result.current.send('old question')
		})

		act(() => {
			result.current.setMessages([])
		})

		expect(result.current.streaming).toBe(false)

		expect(transport.mock.lastCall?.[1].aborted).toBe(true)

		given.resolve(failingStream('boom'))

		await act(() => sending)

		expect(result.current.messages).toEqual([])

		expect(onError).not.toHaveBeenCalled()
	})

	it.for<[string, () => Promise<AsyncIterable<string>>]>([
		['opens', () => Promise.resolve(failingStream('boom'))],
		['fails', () => Promise.reject(new Error('boom'))],
	])(
		'adds no reply to a cleared transcript when the stream %s in the same commit',
		async ([, answer]) => {
			const gate = deferred()

			const transport: ChatTransport = () => gate.promise.then(answer)

			const { result } = renderHook(() => useChatSend({ transport, onError: () => {} }))

			let sending!: Promise<void>

			act(() => {
				sending = result.current.send('old question')
			})

			// One `act` holds the commit until the stream answered.
			await act(async () => {
				result.current.setMessages([])

				gate.resolve()

				await sending
			})

			expect(result.current.messages).toEqual([])
		},
	)

	it('keeps a send that an effect of a child starts in the first commit', async () => {
		const transport = vi.fn(makeStream('Hello'))

		let sending: Promise<void> | undefined

		let messages: ChatMessageData[] = []

		// The effect of a child runs before the effects of the hook.
		function Greeting({ send }: { send: ChatSend['send'] }) {
			useEffect(() => {
				sending = send('hi')
			}, [send])

			return null
		}

		function Chat() {
			const chat = useChatSend({ transport })

			messages = chat.messages

			return createElement(Greeting, { send: chat.send })
		}

		render(createElement(Chat))

		await act(async () => sending)

		expect(messages.map((message) => message.content)).toEqual(['hi', 'Hello'])
	})

	it('keeps the send while setMessages keeps its message or its reply', async () => {
		const { transport, gate } = gatedStream(['Late'], ['Late stops rose'])

		const { result } = renderHook(() => useChatSend({ transport }))

		let sending!: Promise<void>

		act(() => {
			sending = result.current.send('hi')
		})

		act(() => {
			result.current.setMessages((prev) => [...prev, { sender: 'system', content: 'Saved.' }])
		})

		await waitFor(() => expect(result.current.messages.at(-1)?.content).toBe('Late'))

		// The store gives the question its server id.
		act(() => {
			result.current.setMessages((prev) =>
				prev.map((message, index) => (index === 0 ? { ...message, id: 'server-1' } : message)),
			)
		})

		expect(result.current.streaming).toBe(true)

		gate.resolve()

		await act(() => sending)

		expect(result.current.messages.map((message) => message.content)).toEqual([
			'hi',
			'Saved.',
			'Late stops rose',
		])
	})

	it.each<[string, ChatCitation[]]>([
		['its message', []],
		[
			'its cited message',
			[{ id: 'c1', start: 0, end: 2, quote: 'hi', target: 'freight', selector: null }],
		],
	])(
		'keeps the send when setMessages copies %s with a new id before the first chunk',
		async (_, citations) => {
			const gate = deferred()

			const { result } = renderHook(() =>
				useChatSend({
					transport: async (...args) => {
						await gate.promise

						return makeStream('Hello')(...args)
					},
				}),
			)

			let sending!: Promise<void>

			act(() => {
				sending = result.current.send('hi', citations)
			})

			act(() => {
				result.current.setMessages((prev) =>
					structuredClone(prev).map((message) => ({ ...message, id: 'server-1' })),
				)
			})

			gate.resolve()

			await act(() => sending)

			expect(result.current.messages).toHaveLength(2)

			expect(result.current.messages[1]?.content).toBe('Hello')
		},
	)

	it('stop no-ops when nothing is in flight', () => {
		const { result } = renderHook(() => useChatSend({ transport: makeStream('x') }))

		expect(() => result.current.stop()).not.toThrow()

		expect(result.current.streaming).toBe(false)
	})

	it('a send after a stopped send still completes normally', async () => {
		const firstGate = deferred()

		let call = 0

		const transport: ChatTransport = (content, signal, message) => {
			call += 1

			if (call === 1) {
				return (async function* () {
					await firstGate.promise

					yield 'first reply'
				})()
			}

			return makeStream('second reply')(content, signal, message)
		}

		const { result } = renderHook(() => useChatSend({ transport }))

		let firstSend!: Promise<void>

		act(() => {
			firstSend = result.current.send('hi')
		})

		expect(result.current.streaming).toBe(true)

		act(() => {
			result.current.stop()
		})

		firstGate.resolve()

		await act(async () => {
			await firstSend
		})

		await act(async () => {
			await result.current.send('again')
		})

		expect(result.current.messages.at(-1)).toMatchObject({
			sender: 'assistant',
			content: 'second reply',
		})

		expect(result.current.streaming).toBe(false)
	})
})

describe('useChatSend over a stream of parts', () => {
	const chart: ChatPart = { kind: 'embed', id: 'e1', name: 'stops-trend', data: [4, 14] }

	it('lands a reply that arrives as blocks alone', async () => {
		const { result } = renderHook(() => useChatSend({ transport: makeStream([chart]) }))

		await act(async () => {
			await result.current.send('how are stops trending?')
		})

		expect(result.current.messages.at(-1)).toMatchObject({
			sender: 'assistant',
			content: [chart],
		})
	})

	it('keeps prose already streamed when a block arrives after it', async () => {
		const { result } = renderHook(() =>
			useChatSend({ transport: makeStream('Late stops rose.', [chart]) }),
		)

		await act(async () => {
			await result.current.send('how are stops trending?')
		})

		expect(result.current.messages.at(-1)?.content).toEqual([
			{ kind: 'text', id: 'text', text: 'Late stops rose.' },
			chart,
		])
	})

	it('keeps writing prose after a block, without touching it', async () => {
		// The whole point of the widening: one reply holds prose that streams
		// beside a chart that arrived once.
		const { result } = renderHook(() =>
			useChatSend({ transport: makeStream('Late stops', [chart], 'Late stops rose to 14.') }),
		)

		await act(async () => {
			await result.current.send('how are stops trending?')
		})

		expect(result.current.messages.at(-1)?.content).toEqual([
			{ kind: 'text', id: 'text', text: 'Late stops rose to 14.' },
			chart,
		])
	})

	it('marks a failed send failed when the reply arrived as no block at all', async () => {
		const { result } = renderHook(() =>
			useChatSend({ transport: streamThenFail([]), onError: () => {} }),
		)

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[1]).toMatchObject({ sender: 'assistant', failed: true })
	})

	it('keeps a reply that arrived as a block when the send then fails', async () => {
		// `isEmptyContent` reads structure, so a chart with no prose around it is a
		// reply that landed and the rollback must not discard it.
		const { result } = renderHook(() =>
			useChatSend({ transport: streamThenFail([chart]), onError: () => {} }),
		)

		await act(async () => {
			await result.current.send('hi')
		})

		expect(result.current.messages.at(-1)).toMatchObject({
			sender: 'assistant',
			content: [chart],
		})
	})

	it('sends the prose of a block reply again on retry, dropping what it cannot carry', async () => {
		// `retry` re-sends the last *user* message, which holds prose, so the
		// projection is lossless here. Stated so the boundary is on the record.
		const transport = vi.fn(makeStream([chart]))

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('how are stops trending?')
		})

		await act(async () => {
			await result.current.retry()
		})

		expect(transport).toHaveBeenLastCalledWith(
			'how are stops trending?',
			expect.anything(),
			expect.anything(),
		)

		expect(result.current.messages.at(-1)).toMatchObject({ content: [chart] })
	})
})

describe('useChatSend settling a running step', () => {
	const running: ChatToolPart = {
		kind: 'tool',
		id: 't1',
		label: 'Filter shipments',
		status: 'running',
	}

	/** The step as the shell leaves it once the stream is over without settling it. */
	const settled: ChatToolPart = { ...running, status: 'failed' }

	const lastContent = (result: { current: { messages: { content: unknown }[] } }) =>
		result.current.messages.at(-1)?.content

	it('marks a step the transport left running as failed when the stream ends', async () => {
		// The rule that lets a `tool` block carry a running status at all. Without
		// it the step draws a spinner nothing ever stops.
		const { result } = renderHook(() => useChatSend({ transport: makeStream([running]) }))

		await act(async () => {
			await result.current.send('which are late?')
		})

		expect(lastContent(result)).toEqual([settled])
	})

	it('marks it failed when the transport throws after opening it', async () => {
		const { result } = renderHook(() =>
			useChatSend({ transport: streamThenFail([running]), onError: () => {} }),
		)

		await act(async () => {
			await result.current.send('which are late?')
		})

		expect(lastContent(result)).toEqual([settled])
	})

	it('marks it failed when the reader stops the reply', async () => {
		const { transport, gate } = gatedStream(
			[[running]],
			[[{ ...running, status: 'done' } satisfies ChatToolPart]],
		)

		const { result } = renderHook(() => useChatSend({ transport }))

		let sending!: Promise<void>

		act(() => {
			sending = result.current.send('which are late?')
		})

		// `streaming` turns on before the first chunk lands, so wait for the step.
		await waitFor(() => expect(lastContent(result)).toEqual([running]))

		act(() => {
			result.current.stop()
		})

		gate.resolve()

		await act(async () => {
			await sending
		})

		// A call the reader stopped produced no result it can be asked for, so the
		// step says failed rather than leaving them to guess.
		expect(lastContent(result)).toEqual([settled])
	})

	it('leaves a step the transport settled alone', async () => {
		const finished: ChatToolPart = { ...running, status: 'done' }

		const { result } = renderHook(() => useChatSend({ transport: makeStream([finished]) }))

		await act(async () => {
			await result.current.send('which are late?')
		})

		expect(lastContent(result)).toEqual([finished])
	})
})

describe('useChatSend with citations', () => {
	const QUOTE = '@Late stops'

	const scope: ChatCitation = {
		id: 'c1',
		start: 2,
		end: 2 + QUOTE.length,
		quote: QUOTE,
		target: 'dataset',
		selector: { datasets: ['late'] },
	}

	// The draft as the composer holds it: two spaces before the text.
	const draft = `  ${QUOTE} by day `

	const sent = { ...scope, start: 0, end: QUOTE.length }

	const part = { kind: 'text', id: 'text', text: `${QUOTE} by day`, citations: [sent] }

	it('holds the citations on the text part, moved onto the trimmed text', async () => {
		const transport = vi.fn(makeStream('ok'))

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send(draft, [scope])
		})

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: [part] })

		expect(transport).toHaveBeenCalledExactlyOnceWith(`${QUOTE} by day`, expect.any(AbortSignal), {
			parts: [part],
		})
	})

	it('keeps a send with no citations as a string', async () => {
		const { result } = renderHook(() => useChatSend({ transport: makeStream('ok') }))

		await act(async () => {
			await result.current.send('  plain  ', [])
		})

		expect(result.current.messages[0]?.content).toBe('plain')
	})

	it('drops a citation whose quote is not at its address', async () => {
		const { result } = renderHook(() => useChatSend({ transport: makeStream('ok') }))

		await act(async () => {
			await result.current.send(draft, [{ ...scope, start: 3 }])
		})

		expect(result.current.messages[0]?.content).toBe(`${QUOTE} by day`)
	})

	it('sends the citations of the question again on retry', async () => {
		const transport = vi.fn(makeStream('ok'))

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send(draft, [scope])
		})

		await act(async () => {
			await result.current.retry()
		})

		expect(transport).toHaveBeenLastCalledWith(`${QUOTE} by day`, expect.any(AbortSignal), {
			parts: [part],
		})
	})

	it('holds the citations of an edit on the new branch', async () => {
		const transport = vi.fn(makeStream('ok'))

		const { result } = renderHook(() =>
			useChatSend({
				transport,
				defaultMessages: [{ id: 'u1', sender: 'user', content: 'Late stops by day' }],
			}),
		)

		await act(async () => {
			await result.current.edit('u1', draft, [scope])
		})

		expect(result.current.messages[0]).toMatchObject({ sender: 'user', content: [part] })

		expect(transport).toHaveBeenLastCalledWith(`${QUOTE} by day`, expect.any(AbortSignal), {
			parts: [part],
		})
	})
})

describe('useChatSend submitAction', () => {
	const ask: ChatActionPart = {
		kind: 'action',
		id: 'a1',
		prompt: 'Which carrier?',
		title: 'Carrier',
		success: 'Carrier picked',
		input: { kind: 'choice', name: 'carrier', options: [{ value: 'atlas', label: 'Atlas' }] },
	}

	const defaultMessages: ChatMessageData[] = [
		{ id: 'u1', sender: 'user', content: 'Who can take it?' },
		{
			id: 'r1',
			sender: 'assistant',
			content: [{ kind: 'text', id: 't1', text: 'Two carriers can take it.' }, ask],
		},
	]

	it('answers the action, and gives the transport the action with its message', async () => {
		const transport = vi.fn(makeStream())

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'atlas' })
		})

		const answered = { ...ask, result: { carrier: 'atlas' } }

		expect(transport).toHaveBeenCalledWith('', expect.anything(), {
			parts: [],
			action: { messageId: 'r1', part: answered },
		})

		expect(result.current.messages[1]?.content).toEqual([
			{ kind: 'text', id: 't1', text: 'Two carriers can take it.' },
			answered,
		])
	})

	it('revises the message in place, and opens no bubble for a reply of revisions only', async () => {
		const transport: ChatTransport = () =>
			(async function* () {
				yield { revise: 'r1', parts: [{ kind: 'text', id: 't1', text: 'Atlas takes it.' }] }
			})()

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'atlas' })
		})

		expect(result.current.messages).toHaveLength(2)

		const [, revised] = result.current.messages

		expect(revised?.content).toEqual([
			{ kind: 'text', id: 't1', text: 'Atlas takes it.' },
			{ ...ask, result: { carrier: 'atlas' } },
		])

		expect(revised?.revised).toBe(true)
	})

	it('retry sends a failed action again, and hides only the failed reply', async () => {
		const transport = vi.fn(makeStream('Booked.'))

		transport.mockImplementationOnce(() => failingStream('offline'))

		const { result } = renderHook(() =>
			useChatSend({ transport, defaultMessages, onError: () => {} }),
		)

		await act(() => result.current.submitAction('r1', 'a1', { carrier: 'atlas' }))

		const failed = result.current.messages[2]

		expect(failed).toMatchObject({ failed: true })

		await act(() => result.current.retry())

		expect(transport.mock.lastCall).toEqual([
			'',
			expect.any(AbortSignal),
			transport.mock.calls[0]?.[2],
		])

		expect(result.current.messages.map((message) => message.id).slice(0, 2)).toEqual(['u1', 'r1'])

		expect(result.current.messages[2]).toMatchObject({ content: 'Booked.' })

		// The answer of the action is still in the message that asked.
		expect(result.current.messages[1]?.content).toContainEqual({
			...ask,
			result: { carrier: 'atlas' },
		})

		expect(Object.values(result.current.branches)[0]?.ids[0]).toBe(failed?.id)
	})

	it('retry sends the action with the new id of its message', async () => {
		const transport = vi.fn(makeStream('Booked.'))

		transport.mockImplementationOnce(() => failingStream('offline'))

		const { result } = renderHook(() =>
			useChatSend({ transport, defaultMessages, onError: () => {} }),
		)

		await act(() => result.current.submitAction('r1', 'a1', { carrier: 'atlas' }))

		act(() => {
			result.current.setMessages((prev) =>
				structuredClone(prev).map((message) =>
					message.id === 'r1' ? { ...message, id: 'server-1' } : message,
				),
			)
		})

		await act(() => result.current.retry())

		expect(transport.mock.lastCall?.[2].action).toMatchObject({
			messageId: 'server-1',
			part: { id: 'a1', result: { carrier: 'atlas' } },
		})

		expect(result.current.messages.at(-1)).toMatchObject({ content: 'Booked.' })
	})

	it('retry reads the user message that comes after a reply to an action', async () => {
		const transport = vi.fn(makeStream('ok'))

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		await act(() => result.current.submitAction('r1', 'a1', { carrier: 'atlas' }))

		await act(() => result.current.send('When?'))

		await act(() => result.current.retry())

		expect(transport.mock.lastCall?.[0]).toBe('When?')
	})

	it('settles a running step in a message that the stream revised', async () => {
		const step: ChatToolPart = { kind: 'tool', id: 's1', label: 'Book', status: 'running' }

		const transport: ChatTransport = () =>
			(async function* () {
				yield { revise: 'r1', parts: [step] }
			})()

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		await act(() => result.current.submitAction('r1', 'a1', { carrier: 'atlas' }))

		expect(result.current.messages[1]?.content).toContainEqual({ ...step, status: 'failed' })
	})

	it('does not call onSent, because an answer sends no message of the reader', async () => {
		const onSent = vi.fn()

		const { result } = renderHook(() =>
			useChatSend({ transport: makeStream('Booked.'), defaultMessages, onSent }),
		)

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'atlas' })
		})

		expect(result.current.messages).toHaveLength(3)

		expect(onSent).not.toHaveBeenCalled()
	})

	it('answers an ask once', async () => {
		const transport = vi.fn(makeStream())

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'atlas' })
		})

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'other' })
		})

		expect(transport).toHaveBeenCalledTimes(1)
	})

	it('does nothing while a send is in flight', async () => {
		const { transport, gate } = gatedStream(['Hel'], ['Hello'])

		const { result } = renderHook(() => useChatSend({ transport, defaultMessages }))

		let sending: Promise<void> | undefined

		act(() => {
			sending = result.current.send('hi')
		})

		await act(async () => {
			await result.current.submitAction('r1', 'a1', { carrier: 'atlas' })
		})

		expect(transport).toHaveBeenCalledTimes(1)

		await act(async () => {
			gate.resolve()
			await sending
		})

		expect(result.current.messages[1]?.content).toEqual(defaultMessages[1]?.content)
	})
})

describe('useChatSend with an AG-UI agent', () => {
	const args = JSON.stringify({
		prompt: 'Which carrier?',
		title: 'Carrier',
		success: 'Carrier picked',
		input: { kind: 'choice', name: 'carrier', options: [{ value: 'atlas', label: 'Atlas' }] },
	})

	// The two runs of a recorded agent: an ask, and then a revision of the line
	// that the answer makes stale.
	const runs: ChatAgUiEvent[][] = [
		[
			{ type: 'RUN_STARTED', threadId: 't1', runId: 'run1' },
			{ type: 'TEXT_MESSAGE_START', messageId: 'm1', role: 'assistant' },
			{ type: 'TEXT_MESSAGE_CONTENT', messageId: 'm1', delta: 'Two carriers can take it.' },
			{ type: 'TEXT_MESSAGE_END', messageId: 'm1' },
			{
				type: 'TOOL_CALL_START',
				toolCallId: 'c1',
				toolCallName: 'ask_reader',
				parentMessageId: 'm1',
			},
			{ type: 'TOOL_CALL_ARGS', toolCallId: 'c1', delta: args.slice(0, 20) },
			{ type: 'TOOL_CALL_ARGS', toolCallId: 'c1', delta: args.slice(20) },
			{ type: 'TOOL_CALL_END', toolCallId: 'c1' },
			{ type: 'RUN_FINISHED', threadId: 't1', runId: 'run1' },
		],
		[
			{ type: 'RUN_STARTED', threadId: 't1', runId: 'run2' },
			{
				type: 'MESSAGES_SNAPSHOT',
				messages: [
					{ id: 'u1', role: 'user', content: 'Who can take it?' },
					{ id: 'm1', role: 'assistant', content: 'Atlas takes it on Thursday.' },
					{ id: 'tool-1', role: 'tool', toolCallId: 'c1', content: '{"carrier":"atlas"}' },
				],
			},
			{ type: 'RUN_FINISHED', threadId: 't1', runId: 'run2' },
		],
	]

	it('draws the ask of a run, and gives the answer to the next run as a tool message', async () => {
		// The messages of the agent, as the client sends them in each run.
		const history: unknown[] = []
		const shown: { current: ChatMessageData[] } = { current: [] }
		const queue = [...runs]

		const transport: ChatTransport = (content, _signal, message) => {
			history.push(
				message.action
					? toAgUiToolMessage(message.action.part, 'tool-1')
					: { id: 'u1', role: 'user', content },
			)

			const events = (async function* () {
				yield* queue.shift() ?? []
			})()

			return fromAgUiEvents(events, { tool: 'ask_reader', messages: shown.current })
		}

		const { result } = renderHook(() => useChatSend({ transport }))

		await act(async () => {
			await result.current.send('Who can take it?')
		})

		const reply = result.current.messages[1]

		expect(reply?.content).toEqual([
			{ kind: 'text', id: 'm1', text: 'Two carriers can take it.' },
			{ kind: 'action', id: 'c1', ...JSON.parse(args) },
		])

		shown.current = result.current.messages

		await act(async () => {
			await result.current.submitAction(reply?.id ?? '', 'c1', { carrier: 'atlas' })
		})

		expect(history[1]).toEqual({
			id: 'tool-1',
			role: 'tool',
			toolCallId: 'c1',
			content: '{"carrier":"atlas"}',
		})

		expect(result.current.messages).toHaveLength(2)

		expect(result.current.messages[1]).toMatchObject({
			id: reply?.id,
			revised: true,
			content: [
				{ kind: 'text', id: 'm1', text: 'Atlas takes it on Thursday.' },
				{ kind: 'action', id: 'c1', result: { carrier: 'atlas' } },
			],
		})
	})
})
