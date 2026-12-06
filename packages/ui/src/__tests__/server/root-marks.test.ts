// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { hasRootTag, markRoot, rootMarks } from '../../server/root-marks'

// A server writes the stored settings of the reader on the root element of a
// page from the cookies of the request (CONVENTIONS §3.13).

describe('rootMarks', () => {
	it('reads the stored settings of the reader from the cookies of the request', () => {
		expect(rootMarks()).toEqual({ classes: [] })

		expect(
			rootMarks(
				'locale=es; theme=system; density=snug; motion=system; sidebar=locked; surfaces=solid',
			),
		).toEqual({ classes: [] })

		expect(
			rootMarks('theme=dark; density=compact; motion=reduced; sidebar=offcanvas; surfaces=glass'),
		).toEqual({
			classes: ['dark', 'density-root-sm', 'reduced-motion', 'sidebar-offcanvas', 'surfaces-glass'],
		})

		// A light theme on a dark OS needs its own class.
		expect(rootMarks('theme=light; density=loose')).toEqual({
			classes: ['light', 'density-root-lg'],
		})

		// The Focus setting: the aurora, or a preset.
		expect(rootMarks('focus=aurora')).toEqual({ classes: ['focus-aurora'] })

		// `halo` is the old name of `aurora`.
		expect(rootMarks('focus=halo')).toEqual({ classes: ['focus-aurora'] })

		expect(rootMarks('focus=rose; theme=dark')).toEqual({ classes: ['dark', 'focus-rose'] })

		expect(rootMarks('focus=default')).toEqual({ classes: [] })

		// A preset of an app has no class: its color applies at hydration.
		expect(rootMarks('focus=Brand')).toEqual({ classes: [] })

		// A value that is not one of the values of a setting reads as the default.
		expect(rootMarks('theme=%3Cscript%3E; density=__proto__')).toEqual({ classes: [] })
	})
})

describe('markRoot', () => {
	const html = '<!DOCTYPE html><html lang="en" class="antialiased"><head></head></html>'

	it('adds the classes after the classes of the build', () => {
		expect(markRoot(html, { classes: ['dark', 'reduced-motion'] })).toBe(
			'<!DOCTYPE html><html lang="en" class="antialiased dark reduced-motion"><head></head></html>',
		)
	})

	it('adds a class attribute to a root that has none, and leaves a page with no marks as it is', () => {
		expect(markRoot('<html lang="es">', { classes: ['light'] })).toBe(
			'<html lang="es" class="light">',
		)

		expect(markRoot(html, { classes: [] })).toBe(html)
	})
})

describe('hasRootTag', () => {
	it('is true only once the opening tag of the root is whole', () => {
		expect(hasRootTag('<!DOCTYPE html><html lang="e')).toBe(false)

		expect(hasRootTag('<!DOCTYPE html><html lang="en">')).toBe(true)
	})
})
