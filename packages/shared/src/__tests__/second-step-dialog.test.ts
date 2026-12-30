// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import type { LocaleProviderProps } from 'ui/providers/locale'
import { LocaleProvider } from 'ui/providers/locale'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
// The dialog loads this module when it opens. This import loads it before the wait starts.
import '../auth/second-step'
import { bifrost } from '../auth/bifrost'
import { SecondStepDialog } from '../auth/second-step-dialog'
import {
	ensureRecentSignIn,
	ensureSecondStep,
	setSecondStepDialog,
} from '../auth/second-step-request'
import { catalogs } from '../locale/catalogs'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

// A request can take its time to read the session and the factors. The test
// waits for the actual handoff to the host, not for a number of event loop turns.
let requestStarted = () => {}

vi.mock('../auth/second-step-request', async (original) => {
	const actual = await original<typeof import('../auth/second-step-request')>()

	return {
		...actual,
		setSecondStepDialog: vi.fn<typeof actual.setSecondStepDialog>((open) =>
			actual.setSecondStepDialog(
				open &&
					((request) => {
						const answer = open(request)

						requestStarted()

						return answer
					}),
			),
		),
	}
})

vi.mock('../auth/bifrost', () => ({
	bifrost: { POST: vi.fn(async () => ({ response: new Response(null, { status: 204 }) })) },
}))

// React asks for this flag before it lets `act` flush the work of a test.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let unmount = () => {}
let panelLoaded = false

beforeEach(() => {
	// A failed case can leave a one-shot proof in the mock. Each case starts
	// with a successful send of the emailed code.
	vi.mocked(bifrost.POST)
		.mockReset()
		.mockResolvedValue({
			response: new Response(null, { status: 204 }),
		} as never)

	// The panel travels after paint and the jsdom animation stub ends on a
	// frame. The test owns those frames, but leaves the gateway and module
	// loader on the real clock.
	vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
})

afterEach(() => {
	unmount()

	unmount = () => {}

	requestStarted = () => {}
})

const dialog = () => document.querySelector('[role="dialog"]')

const button = (name: string) =>
	[...document.querySelectorAll('button')].find(
		(each) => each.textContent === name,
	) as HTMLButtonElement

/**
 * Mounts the dialog host, and asks for the second step of a user with emailed codes.
 * Returns the answer of `ensureSecondStep` in an object, so that an `await` of this
 * function does not wait for the answer.
 */
async function openDialog() {
	vi.stubGlobal(
		'fetch',
		vi.fn(async ({ url }: Request) => {
			if (url.endsWith('/auth/mfa')) {
				return Response.json({
					enabled: true,
					email: true,
					passkeys: 0,
					totp: false,
					recovery_codes: 0,
				})
			}

			return Response.json(
				url.endsWith('/auth/account')
					? { user: { email: 'me@example.com' }, has_password: true }
					: { two_step: false, created_at: '2026-01-01T00:00:00.000Z' },
			)
		}),
	)

	const host = document.body.appendChild(document.createElement('div'))

	const root = createRoot(host)

	unmount = () => {
		act(() => root.unmount())

		host.remove()
	}

	// The third argument gives the children, which the props type requires.
	const props = { locale: 'en', catalogs } as LocaleProviderProps

	await act(async () =>
		root.render(createElement(LocaleProvider, props, createElement(SecondStepDialog))),
	)

	return ask()
}

/** Starts the request within act, and flushes the dialog chunk before reading the DOM. */
async function ask(check: () => Promise<boolean> = ensureSecondStep) {
	const entered = new Promise<void>((resolve) => {
		requestStarted = resolve
	})

	let verified!: Promise<boolean>

	await act(async () => {
		verified = check()

		// The answer is pending until the user acts. If it settles before
		// the handoff, fail now rather than waiting for a dialog that cannot open.
		await Promise.race([
			entered,
			verified.then(() => {
				throw new Error('The request ended before it reached the dialog.')
			}),
		])

		// The dialog caches its successful import for the rest of this file.
		if (!panelLoaded) {
			await vi.dynamicImportSettled()
			panelLoaded = true
		}
	})

	expect(dialog()).not.toBeNull()

	return { verified }
}

/** Runs the frames of the exit instead of waiting for wall-clock time. */
async function closed() {
	await act(async () => {
		vi.runAllTimers()
	})

	expect(dialog()).toBeNull()
}

describe('SecondStepDialog', () => {
	it('asks for the emailed code, and gives no second step on a cancel', async () => {
		const { verified } = await openDialog()

		expect(dialog()?.textContent).toContain('Check your email')

		await act(async () => button('Cancel').click())

		expect(await verified).toBe(false)

		await closed()
	})

	it('keeps the dialog of the next request open when the proof of a closed one passes late', async () => {
		const { verified: first } = await openDialog()

		let pass = (_: { response: Response }) => {}

		vi.mocked(bifrost.POST).mockReturnValueOnce(
			new Promise((resolve) => {
				pass = resolve
			}) as never,
		)

		const field = document.querySelector('input[name="code"]') as HTMLInputElement

		// A whole code in one edit submits the form, as an autofill does.
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
				field,
				'123456',
			)

			field.dispatchEvent(new Event('input', { bubbles: true }))
		})

		expect(bifrost.POST).toHaveBeenLastCalledWith('/auth/session/verify', {
			body: { email_code: '123456' },
		})

		await act(async () => button('Cancel').click())

		expect(await first).toBe(false)

		await closed()

		const { verified: second } = await ask()

		await act(async () => pass({ response: new Response(null, { status: 204 }) }))

		// A dialog in its exit is inert.
		expect(dialog()?.hasAttribute('inert')).toBe(false)

		await act(async () => button('Cancel').click())

		// The request of the open dialog still gets the answer of the user.
		expect(await second).toBe(false)
	})

	it('ends the open request when a request of the other kind takes the dialog', async () => {
		const { verified } = await openDialog()

		const { verified: recent } = await ask(ensureRecentSignIn)

		expect(await verified).toBe(false)

		expect(document.querySelector('input[type="password"]')).not.toBeNull()

		await act(async () => button('Cancel').click())

		expect(await recent).toBe(false)
	})

	it('gives no second step when the page goes away with the dialog open', async () => {
		const { verified } = await openDialog()

		unmount()

		unmount = () => {}

		expect(await verified).toBe(false)
	})

	it('gives no second step when the page goes away before the dialog opens', async () => {
		const { verified } = await openDialog()

		await act(async () => button('Cancel').click())

		await verified

		const open = vi.mocked(setSecondStepDialog).mock.lastCall?.[0]

		const next = open?.({ kind: 'second-step', methods: ['email'] })

		unmount()

		unmount = () => {}

		expect(await next).toBe(false)
	})
})
