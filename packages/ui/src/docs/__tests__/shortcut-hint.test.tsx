import { act, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { hydrateOnPlatform, serverMarkup } from '../../__tests__/helpers/hydrate.tsx'
import { renderUI } from '../../__tests__/helpers/render-ui.tsx'
import { ShortcutHint } from '../kit/shortcut-hint.tsx'
import { shortcutRootClasses } from '../kit/shortcut-marks.ts'
import KeyboardShortcut from '../pages/components/command-palette/keyboard-shortcut.tsx'

// The key of an example is in the HTML of the build, so it is in the first
// paint. The build cannot know the platform, so it writes the two texts and
// shows ⌘. On other platforms, a root class of the docs server shows ⌃ from
// the first paint. After the hydration, the platform of the client decides.
// The markup keeps the two texts, so the key keeps its size (CONVENTIONS
// §3.13).

const hint = (
	<kbd>
		<ShortcutHint keyName="J" />
	</kbd>
)

/** The text that the key shows: jsdom has no style sheet, so it reads the `invisible` class. */
const shown = (container: Element) =>
	[...container.querySelectorAll('kbd span span')]
		.filter((text) => !text.classList.contains('invisible'))
		.map((text) => text.textContent)
		.join('')

describe('ShortcutHint', () => {
	it('is in the HTML of the build, and stays on Apple platforms', () => {
		expect(hydrateOnPlatform(hint, 'MacIntel', shown)).toEqual({ before: '⌘J', after: '⌘J' })
	})

	it('shows ⌃ after the hydration on other platforms', () => {
		expect(hydrateOnPlatform(hint, 'Win32', shown)).toEqual({ before: '⌘J', after: '⌃J' })
	})

	it.each(['MacIntel', 'Win32'])(
		'keeps the two texts in the markup through the hydration on %s',
		(platform) => {
			expect(hydrateOnPlatform(hint, platform)).toEqual({ before: '⌘J⌃J', after: '⌘J⌃J' })
		},
	)

	it('shows ⌃ and hides ⌘ under the root class of a platform that is not Apple', () => {
		const [root] = shortcutRootClasses('Windows NT 10.0')

		const [command, control] = serverMarkup(hint).querySelectorAll('kbd span span')

		expect(command?.className).toContain(`[:root.${root}_&]:invisible`)

		expect(control?.className).toContain(`[:root.${root}_&]:visible`)
	})

	// A request can name another platform than the client reads, such as under a
	// user-agent override. tinykeys binds by the client, so its platform wins.
	it('drops the root rule after the hydration, so the platform of the client decides', () => {
		const [root] = shortcutRootClasses('Windows NT 10.0')

		const ruled = (container: Element) => String(container.innerHTML.includes(`:root.${root}`))

		expect(hydrateOnPlatform(hint, 'MacIntel', ruled)).toEqual({ before: 'true', after: 'false' })
	})
})

describe('shortcutRootClasses', () => {
	it.each([
		'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
		'Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
		'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
	])('marks the root for a platform that is not Apple: %s', (userAgent) => {
		expect(shortcutRootClasses(userAgent)).toEqual(['docs-mod-control'])
	})

	it.each([
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
		'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
		'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
		'',
	])('does not mark the root for an Apple platform or no header: %j', (userAgent) => {
		expect(shortcutRootClasses(userAgent)).toEqual([])
	})

	it.each([
		['"Windows"', ['docs-mod-control']],
		['"Linux"', ['docs-mod-control']],
		['"Chrome OS"', ['docs-mod-control']],
		['"macOS"', []],
		['"iOS"', []],
	])('reads the client hint %s before the User-Agent header', (hint, classes) => {
		expect(shortcutRootClasses('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', hint)).toEqual(
			classes,
		)
	})
})

describe('the Keyboard shortcut example of the command palette', () => {
	// tinykeys resolves `$mod` to ctrlKey on non-Apple platforms; jsdom is non-Apple.
	function press(key: string) {
		act(() => {
			window.dispatchEvent(
				new KeyboardEvent('keydown', {
					key: key.toLowerCase(),
					code: `Key${key}`,
					ctrlKey: true,
					bubbles: true,
					cancelable: true,
				}),
			)
		})
	}

	it('leaves the key of the site search alone', () => {
		renderUI(<KeyboardShortcut />)

		press('K')

		expect(screen.queryByRole('dialog')).toBeNull()
	})

	it('opens from the key that its button shows', () => {
		renderUI(<KeyboardShortcut />)

		expect(screen.getByRole('button', { name: /Search commands/ }).textContent).toContain('⌃J')

		press('J')

		expect(screen.queryByRole('dialog')).not.toBeNull()
	})
})
