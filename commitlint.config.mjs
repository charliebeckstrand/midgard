/**
 * The header that Dependabot writes for a group of updates in
 * `.github/dependabot.yml`. For one update, the header names the action, the
 * two versions, the group, and the count of directories. That header can be
 * longer than `header-max-length`, and no Dependabot setting makes it shorter.
 */
const dependabotGroupHeader =
	/^chore: bump (.+ in )?the [\w-]+ group across \d+ director(y|ies)( with \d+ updates?)?$/

export default {
	extends: ['@commitlint/config-conventional'],
	// Commitlint also keeps its default ignores, such as a merge or a revert
	// header. Each other header keeps all the rules, the limit of 100
	// characters included.
	ignores: [(message) => dependabotGroupHeader.test(message.split('\n')[0] ?? '')],
	rules: {
		'scope-enum': [
			2,
			'always',
			[
				'admin',
				'auth',
				'docs',
				'elections',
				'numbers',
				'picks',
				'places',
				'shared',
				'ui',
				'vinyl',
				'midgard',
			],
		],
	},
}
