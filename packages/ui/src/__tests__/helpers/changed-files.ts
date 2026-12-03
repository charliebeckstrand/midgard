import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

/** Runs git in `dir`, and gives each line of its output. */
function gitLines(dir: string, args: string[]): string[] {
	return execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).split('\n').filter(Boolean)
}

/**
 * The files under `dir` that the work tree changes since the commit `base`,
 * with the new files that git does not ignore, as `vitest --changed` finds
 * them. A file that the work tree deletes is not in the result.
 *
 * @param base - The commit to compare with, such as the merge base of a branch.
 * @param dir - The folder to search, in a git work tree.
 * @returns The absolute path of each file.
 */
export function changedFiles(base: string, dir: string): string[] {
	return [
		...gitLines(dir, ['diff', '--name-only', '--relative', '--diff-filter=d', base]),
		...gitLines(dir, ['ls-files', '--others', '--exclude-standard']),
	].map((file) => join(dir, file))
}
