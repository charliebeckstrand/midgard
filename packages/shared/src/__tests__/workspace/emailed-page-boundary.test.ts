// @vitest-environment node
import { join } from 'node:path'
import { sourceFiles } from 'ui/scripts/source/walk'
import { describe, expect, it } from 'vitest'
import { workspaceKey, workspaceRoot } from './roots'

// Emailed page boundary.
//
// The gateway emails links to `/verify-email`, `/reset-password`, and
// `/forgot-password`. The reader can open one with a live session, such as the
// link that undoes a change of the email. A `(guest)` layout sends a signed-in
// user away, so no page that an email links to is in that group.

/** A page that an email links to, with the folders between `app/` and its segment. */
const EMAILED_PAGE =
	/^apps\/[^/]+\/app\/(?:(.*)\/)?(?:verify-email|reset-password|forgot-password)\/page\.tsx$/

describe('emailed page boundary', () => {
	const pages = [...sourceFiles([join(workspaceRoot, 'apps')], workspaceKey).keys()].filter(
		(file) => EMAILED_PAGE.test(file),
	)

	it('reads the pages that an email links to', () => {
		// A walk that read no page would pass the case below with an empty list.
		expect(pages.length).toBeGreaterThan(2)
	})

	it('keeps each page out of the guest layout', () => {
		expect(
			pages.filter((file) => EMAILED_PAGE.exec(file)?.[1]?.split('/').includes('(guest)')),
			'pages that a signed-in reader cannot open (move them out of `(guest)`)',
		).toEqual([])
	})
})
