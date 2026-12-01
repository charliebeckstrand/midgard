// CLAUDE.md §2.3 forbids an em dash in a commit message. The rule holds it in
// the `commit-msg` hook and in the `PR title` workflow, for each author.
const noEmDash = ({ header, body, footer }) => [
	![header, body, footer].some((part) => part?.includes('\u2014')),
	'do not write an em dash; use a comma, a colon, or a new sentence',
];

export default {
	extends: ['@commitlint/config-conventional'],
	plugins: [{ rules: { 'no-em-dash': noEmDash } }],
	rules: {
		'no-em-dash': [2, 'always'],
		'scope-enum': [2, 'always', ['admin', 'auth', 'docs', 'elections', 'numbers', 'picks', 'places', 'shared', 'ui', 'midgard']],
	},
};
