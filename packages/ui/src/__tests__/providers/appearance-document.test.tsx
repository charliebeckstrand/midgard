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
	// The stylesheet holds the bytes of the basic font faces, so the provider
	// renders no font link.
	it('puts no link and no script in the document', () => {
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

		expect(doc.querySelectorAll('link')).toHaveLength(0)

		expect(doc.querySelectorAll('script')).toHaveLength(0)
	})
})
