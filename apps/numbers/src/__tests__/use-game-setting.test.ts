// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement as h } from 'react'
import { writeCookie } from 'ui/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameSettingsProvider } from '../components/game-settings'
import { useGameSetting, useGameSettingChange } from '../hooks/use-game-setting'
import type { GameSettings } from '../utilities/settings'
import { SETTINGS } from '../utilities/settings'

afterEach(() => {
	cleanup()

	for (const { cookie } of Object.values(SETTINGS)) writeCookie(cookie, '', 0)

	window.localStorage.clear()

	vi.restoreAllMocks()
})

/** Renders `useGameSetting(name)` under the settings of a request. */
function renderSetting<Name extends keyof GameSettings>(
	name: Name,
	settings: GameSettings = {
		autoDraw: true,
		showScore: true,
		placementOrder: true,
		difficulty: 'normal',
	},
) {
	const wrapper = ({ children }: { children: ReactNode }) =>
		h(GameSettingsProvider, { settings, children })

	return renderHook(() => useGameSetting(name), { wrapper })
}

/** Puts the copy `value` of a setting in the storage as another tab does, and gives this tab the event. */
function writeCopyInOtherTab(cookie: string, value: string) {
	window.localStorage.setItem(cookie, value)

	window.dispatchEvent(new StorageEvent('storage', { key: cookie, newValue: value }))
}

describe('useGameSetting', () => {
	it('gives the default with no cookie', () => {
		expect(renderSetting('autoDraw').result.current[0]).toBe(true)

		expect(renderSetting('showScore').result.current[0]).toBe(true)
	})

	it('reads the cookie', () => {
		writeCookie(SETTINGS.showScore.cookie, 'off')

		expect(
			renderSetting('showScore', {
				autoDraw: true,
				showScore: false,
				placementOrder: true,
				difficulty: 'normal',
			}).result.current[0],
		).toBe(false)
	})

	it('writes the cookie, and tells each reader in the tab', () => {
		const first = renderSetting('autoDraw')
		const second = renderSetting('autoDraw')

		act(() => first.result.current[1](false))

		expect(document.cookie).toContain(`${SETTINGS.autoDraw.cookie}=off`)

		expect(first.result.current[0]).toBe(false)

		expect(second.result.current[0]).toBe(false)

		act(() => second.result.current[1](true))

		expect(document.cookie).toContain(`${SETTINGS.autoDraw.cookie}=on`)

		expect(first.result.current[0]).toBe(true)
	})

	it('changes the copy of a write that equals the copy, so the other tabs get the storage event', () => {
		const { cookie } = SETTINGS.autoDraw

		// The cookie expired, and the copy of an older write stays.
		window.localStorage.setItem(cookie, 'off')

		const { result } = renderSetting('autoDraw')

		expect(result.current[0]).toBe(true)

		// A browser fires the `storage` event in the other tabs only when the
		// stored value changes, so the write must change the copy: it removes the
		// copy, and then sets it.
		const remove = vi.spyOn(Storage.prototype, 'removeItem')

		const set = vi.spyOn(Storage.prototype, 'setItem')

		act(() => result.current[1](false))

		expect(remove).toHaveBeenCalledWith(cookie)

		expect(set).toHaveBeenCalledWith(cookie, 'off')

		expect(remove.mock.invocationCallOrder[0]).toBeLessThan(set.mock.invocationCallOrder[0] ?? 0)

		expect(window.localStorage.getItem(cookie)).toBe('off')
	})

	it('follows a write in another tab before and after its cookie comes', () => {
		const { cookie } = SETTINGS.autoDraw

		writeCookie(cookie, 'on')

		const { result, rerender } = renderSetting('autoDraw')

		// The `storage` event of a write in another tab can come before this tab
		// can read the cookie of that write.
		act(() => writeCopyInOtherTab(cookie, 'off'))

		expect(result.current[0]).toBe(false)

		writeCookie(cookie, 'off')

		rerender()

		expect(result.current[0]).toBe(false)

		// The cookie held the value of the copy, so the cookie wins again.
		writeCookie(cookie, 'on')

		rerender()

		expect(result.current[0]).toBe(true)
	})

	it('reads the cookie when another tab removes the copy', () => {
		const { cookie } = SETTINGS.autoDraw

		writeCookie(cookie, 'off')

		const { result } = renderSetting('autoDraw')

		act(() => {
			window.dispatchEvent(new StorageEvent('storage', { key: cookie, newValue: null }))
		})

		expect(result.current[0]).toBe(false)
	})

	it('puts a copy of a write in the storage, for the other tabs', () => {
		const { result } = renderSetting('showScore')

		act(() => result.current[1](false))

		expect(window.localStorage.getItem(SETTINGS.showScore.cookie)).toBe('off')
	})

	it('writes the level of the CPU', () => {
		const { result } = renderSetting('difficulty')

		expect(result.current[0]).toBe('normal')

		act(() => result.current[1]('hard'))

		expect(document.cookie).toContain(`${SETTINGS.difficulty.cookie}=hard`)

		expect(result.current[0]).toBe('hard')
	})

	it('keeps each setting apart', () => {
		const autoDraw = renderSetting('autoDraw')
		const showScore = renderSetting('showScore')

		act(() => showScore.result.current[1](false))

		expect(showScore.result.current[0]).toBe(false)

		expect(autoDraw.result.current[0]).toBe(true)
	})
})

describe('useGameSettingChange', () => {
	const { cookie } = SETTINGS.autoDraw

	it('runs the action one time for a change in another tab, before its cookie comes', () => {
		writeCookie(cookie, 'off')

		const onChange = vi.fn()

		renderHook(() => useGameSettingChange('autoDraw', onChange))

		writeCopyInOtherTab(cookie, 'on')

		expect(onChange).toHaveBeenCalledExactlyOnceWith(true)

		writeCookie(cookie, 'on')

		writeCopyInOtherTab(cookie, 'on')

		expect(onChange).toHaveBeenCalledOnce()
	})

	it('starts from the copy when the component mounts before the cookie comes', () => {
		writeCookie(cookie, 'off')

		const reader = renderSetting('autoDraw')

		act(() => writeCopyInOtherTab(cookie, 'on'))

		expect(reader.result.current[0]).toBe(true)

		const onChange = vi.fn()

		renderHook(() => useGameSettingChange('autoDraw', onChange))

		// A change of a different setting changes nothing here.
		act(() => writeCopyInOtherTab(SETTINGS.showScore.cookie, 'on'))

		expect(onChange).not.toHaveBeenCalled()

		writeCookie(cookie, 'on')

		reader.rerender()
	})

	it('runs no action after the component unmounts', () => {
		writeCookie(cookie, 'off')

		const onChange = vi.fn()

		const { unmount } = renderHook(() => useGameSettingChange('autoDraw', onChange))

		unmount()

		writeCopyInOtherTab(cookie, 'on')

		expect(onChange).not.toHaveBeenCalled()
	})
})
