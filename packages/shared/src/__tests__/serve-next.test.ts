// @vitest-environment node
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Agent, get } from 'node:http'
import type { AddressInfo } from 'node:net'
import { format } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppServerOptions } from '../server/serve-next'
import { createAppServer } from '../server/serve-next'

let cleanup: (() => void) | undefined

afterEach(() => cleanup?.())

/** A compression layer that passes each request through. */
const pass = (_request: IncomingMessage, _response: ServerResponse, next: () => void) => next()

/** Starts an app server on a free port, with a keep-alive time far past the test. */
async function start(overrides: Partial<AppServerOptions> = {}) {
	const options: AppServerOptions = {
		handle: async (_request, response) => {
			response.end('ok')
		},
		compress: pass,
		close: vi.fn(async () => {}),
		exit: vi.fn(),
		...overrides,
	}

	const { server, stop } = createAppServer(options)

	server.keepAliveTimeout = 60_000

	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))

	const agent = new Agent({ keepAlive: true, maxSockets: 1 })

	cleanup = () => {
		agent.destroy()

		server.closeAllConnections()

		server.close()
	}

	return { server, stop, options, agent, port: (server.address() as AddressInfo).port }
}

/** Sends one request to `path`, and resolves with its status and body. */
function request(
	port: number,
	agent: Agent,
	path = '/',
): Promise<{ status: number; body: string }> {
	return new Promise((resolve, reject) => {
		get({ port, host: '127.0.0.1', agent, path }, (reply) => {
			const chunks: Buffer[] = []

			reply.on('data', (chunk: Buffer) => chunks.push(chunk))

			reply.on('end', () =>
				resolve({ status: reply.statusCode ?? 0, body: Buffer.concat(chunks).toString() }),
			)
		}).on('error', reject)
	})
}

describe('createAppServer', () => {
	it('answers a request that the handler fails with a 500', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		const { port, agent } = await start({ handle: () => Promise.reject(new Error('boom')) })

		expect(await request(port, agent)).toEqual({ status: 500, body: 'Internal Server Error' })
	})

	it('logs the URL of a failed request as text, also when it holds a format specifier', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})

		const { port, agent } = await start({ handle: () => Promise.reject(new Error('boom')) })

		await request(port, agent, '/%s')

		expect(format(...(log.mock.calls[0] ?? []))).toMatch(
			/^Failed to handle request for \/%s Error: boom/,
		)
	})

	it('closes Next and exits with the code of the signal after a stop', async () => {
		const { server, stop, options, port, agent } = await start()

		await request(port, agent)

		stop(143)

		await vi.waitFor(() => expect(options.exit).toHaveBeenCalledWith(143))

		expect(options.close).toHaveBeenCalledOnce()

		expect(server.listening).toBe(false)
	})

	// A load balancer keeps its connections open and sends on them without a
	// pause. The stop must not wait for a pause that does not come.
	//
	// The agent has one socket, so the second request comes on the connection of
	// the first. The handler holds that request open until the stop starts. Thus
	// the stop always meets an open response on a keep-alive connection, on a
	// fast machine and on a slow one.
	it('stops while a keep-alive connection keeps sending requests', async () => {
		let handled = 0

		let reused!: () => void

		const second = new Promise<void>((resolve) => {
			reused = resolve
		})

		let release!: () => void

		const held = new Promise<void>((resolve) => {
			release = resolve
		})

		const { stop, options, port, agent } = await start({
			handle: async (_request, response) => {
				handled++

				if (handled === 2) {
					reused()

					await held
				}

				response.end('ok')
			},
		})

		let sending = true

		const traffic = (async () => {
			while (sending) await request(port, agent).catch(() => undefined)
		})()

		await second

		stop(143)

		release()

		await vi.waitFor(() => expect(options.exit).toHaveBeenCalledWith(143), { timeout: 2000 })

		sending = false

		await traffic
	})
})
