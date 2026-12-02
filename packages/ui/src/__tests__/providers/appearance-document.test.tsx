import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AppearanceProvider, useAppearance } from '../../providers/appearance'

function ThemeProbe() {
	return <span data-testid="theme">{useAppearance().theme}</span>
}

/**
 * Parses server markup of a whole document. The parsed nodes are in another
 * realm, so the checks read plain attributes and not the DOM matchers.
 */
function parse(html: string) {
	return new DOMParser().parseFromString(html, 'text/html')
}

describe('AppearanceProvider in the server document', () => {
	it('puts a preload of the font file in the head, and no script in the document', () => {
		const doc = parse(
			renderToString(
				<html lang="en">
					<head />
					<body>
						<AppearanceProvider>
							<ThemeProbe />
						</AppearanceProvider>
					</body>
				</html>,
			),
		)

		expect(doc.body.querySelector('[data-testid="theme"]')?.textContent).toBe('system')

		// The browser requests the font from the head, before the modules of the page.
		const preload = doc.head.querySelector('link[rel="preload"][as="font"]')

		expect(preload?.getAttribute('href')).toMatch(/google-sans-flex-latin\.woff2$/)

		expect(preload?.getAttribute('type')).toBe('font/woff2')

		// A font request is a CORS request, so the face uses the preloaded file only with `crossorigin`.
		expect(preload?.getAttribute('crossorigin')).toBe('')

		expect(preload?.getAttribute('fetchpriority')).toBe('high')

		// No script loads the face, so nothing blocks the parse or the first paint.
		expect(doc.querySelectorAll('script')).toHaveLength(0)
	})

	it('renders no preload with font={false}', () => {
		const doc = parse(
			renderToString(
				<html lang="en">
					<head />
					<body>
						<AppearanceProvider font={false}>
							<ThemeProbe />
						</AppearanceProvider>
					</body>
				</html>,
			),
		)

		expect(doc.body.firstElementChild?.getAttribute('data-testid')).toBe('theme')

		expect(doc.querySelectorAll('script')).toHaveLength(0)

		expect(doc.head.querySelector('link[rel="preload"]')).toBeNull()
	})
})
