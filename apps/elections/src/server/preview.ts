import type { Metadata } from 'next'
import type { Election } from '../elections/registry'
import { electionPath } from '../elections/registry'
import { readDrawerStep } from '../utilities/elections-url'
import type { PreviewScope } from '../utilities/preview'
import { previewDescription, previewScope, previewTitle, scopePath } from '../utilities/preview'
import { APP_DESCRIPTION } from '../utilities/trail'
import type { SearchParams } from './drawer'
import { readSearch } from './drawer'
import { electionResults } from './results'

/** The size of the picture of a preview, in px. Each message app shows this ratio with no crop. */
export const PREVIEW_SIZE = { width: 1200, height: 630 }

/** The scope of the page of an election. */
export const ELECTION_SCOPE: PreviewScope = { state: null, contest: null, district: null }

/** The picture of the page of a path, which the `preview-image` route of the page draws. */
function previewImage(path: string, alt: string) {
	return { ...PREVIEW_SIZE, url: `${path}/preview-image`, alt }
}

/**
 * The link preview of a page that lists elections, newest first. It takes the
 * picture of the newest election.
 */
export function listPreview(
	title: string,
	elections: readonly Election[],
): NonNullable<Metadata['openGraph']> {
	const [newest] = elections

	return {
		title,
		description: APP_DESCRIPTION,
		images: newest && previewImage(electionPath(newest), `${newest.year} ${newest.name}`),
	}
}

/**
 * The link preview of an address of an election: its title, its called result,
 * and its picture. The `preview-image` route of the page that shows the scope
 * draws the picture, so an address with an open Drawer takes the picture of
 * the page of its race.
 *
 * @param page - The scope of the page.
 */
export async function readPreview(
	election: Election,
	page: PreviewScope,
	searchParams: SearchParams,
): Promise<NonNullable<Metadata['openGraph']>> {
	const [results, search] = await Promise.all([electionResults(election), readSearch(searchParams)])

	const scope = previewScope(election, results, page, readDrawerStep(election, search))

	// The picture of a district is the picture of its office in the state.
	const alt = previewDescription(results, { ...scope, district: null })

	return {
		title: previewTitle(election, scope),
		description: previewDescription(results, scope),
		images: previewImage(scopePath(election, scope), alt),
	}
}
