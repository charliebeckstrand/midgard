import { readFileSync } from 'node:fs'
import path from 'node:path'
import { connection } from 'next/server'
import { isDevServer } from '../server/env'

/** The ID of the build that this server runs, after the first read. */
let buildId: string | undefined

/** The answer with an ID, which goes to no cache. */
function answer(id: string): Response {
	return new Response(id, {
		headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
	})
}

/**
 * The route handler that gives the ID of the build that the server runs, as
 * plain text. An app with `LiveRefresh` or `useBuildWatch` serves it at
 * `/api/build`.
 *
 * @remarks
 * Next writes the ID to `.next/BUILD_ID`, and its server reads the same file.
 * A deploy runs a new build, so the server then gives a new ID. The answer
 * goes to no cache, so each read gets the ID of the server that answers.
 * `next dev` writes no ID and applies each edit in place, so there the ID is
 * always `development`.
 */
export async function GET(): Promise<Response> {
	// The ID is known only when the server runs, not when the build prerenders.
	await connection()

	if (isDevServer()) return answer('development')

	buildId ??= readFileSync(path.join(process.cwd(), '.next', 'BUILD_ID'), 'utf8').trim()

	return answer(buildId)
}
