import { readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

/** The root of the repository. */
export const workspaceRoot = join(import.meta.dirname, '..', '..', '..', '..', '..')

/**
 * The trees of the consumers of `ui` that a build bundles: the apps, `auth`,
 * and `shared`. A check that holds a rule of `ui` on its consumers reads them.
 */
export const CONSUMER_ROOTS: readonly string[] = [
	join(workspaceRoot, 'apps'),
	join(workspaceRoot, 'packages', 'auth'),
	join(workspaceRoot, 'packages', 'shared'),
]

/**
 * The path of `file` relative to {@link workspaceRoot}, with `/` separators,
 * so that a failure line is the same on a Windows checkout.
 */
export function workspaceKey(file: string): string {
	return relative(workspaceRoot, file).split(sep).join('/')
}

/**
 * The rule documents: the three at the repository root, the rules of a review
 * in `.claude/skills/review/rules.md`, and the section files of CONVENTIONS.md
 * in `.claude/rules/conventions` and its folders. Each package follows them.
 * Paths are relative to {@link workspaceRoot}.
 */
export const RULE_DOCUMENTS: readonly string[] = [
	'CLAUDE.md',
	'CONVENTIONS.md',
	'STE.md',
	'.claude/skills/review/rules.md',
	...readdirSync(join(workspaceRoot, '.claude', 'rules', 'conventions'), {
		encoding: 'utf8',
		recursive: true,
	})
		.filter((name) => name.endsWith('.md'))
		.map((name) => `.claude/rules/conventions/${name.split(sep).join('/')}`)
		.sort(),
]
