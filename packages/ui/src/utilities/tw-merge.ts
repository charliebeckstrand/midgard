import type {
	ClassValidator,
	ExperimentalParseClassNameParam,
	ExperimentalParsedClassName,
} from 'tailwind-merge'
import { extendTailwindMerge, validators } from 'tailwind-merge'
import type { UtilityEntry } from '../core/density/utility-table'
import { utilityTable } from '../core/density/utility-table'

/** A stepped utility, such as `density-px`. */
type SteppedGroup = `density-${keyof typeof utilityTable}`

/** A stop of a ring utility: a number, as the ring utility takes it. */
const ringStop: ClassValidator[] = [validators.isNumber]

/** The value of a stepped utility: a list in brackets, such as `[2,3,4]`. */
const stepList: ClassValidator[] = [validators.isArbitraryValue]

const utilities = (Object.entries(utilityTable) as [string, UtilityEntry][]).map(
	([name, entry]) => ({
		name,
		stepped: `density-${name}` as SteppedGroup,
		plain: entry.group ?? name,
		ring: entry.ring === true,
	}),
)

/** The stepped group of each plain group, such as `density-px` for `px`. */
const steppedByPlain: Record<string, SteppedGroup | undefined> = Object.fromEntries(
	utilities.map(({ plain, stepped }) => [plain, stepped]),
)

/**
 * The class groups of the density utilities. Each stepped utility has a group
 * with its stepped ring form. Each plain ring utility joins the group of its
 * property, so a later `px-4` replaces a `px-ring-2`.
 */
const classGroups = Object.fromEntries(
	utilities.flatMap(({ name, stepped, plain, ring }) => {
		const steppedGroup = { [stepped]: stepList, ...(ring ? { [`${stepped}-ring`]: stepList } : {}) }

		const ringGroups = ring ? [[plain, [{ [`${name}-ring`]: ringStop }]]] : []

		return [[stepped, [steppedGroup]], ...ringGroups]
	}),
)

/**
 * The touch gaps of `core/touch/gap.ts`. Each one has its own group, because a
 * touch gap also writes the cap of the hit areas, and a plain gap does not.
 */
const touchGaps = {
	'touch-gap': [{ 'touch-gap': ringStop }],
	'touch-gap-x': [{ 'touch-gap-x': ringStop }],
	'touch-gap-y': [{ 'touch-gap-y': ringStop }],
}

Object.assign(classGroups, touchGaps)

/**
 * The conflicts of the touch gaps. A later touch gap replaces each gap of its
 * axes. A later plain gap of one axis (`gap-y-2`) keeps the touch gap: the
 * plain gap comes later in the CSS, so it sets the gap, and the cap stays. A
 * cap under the real space is safe (`TouchTarget`). A later `gap-*` or a later
 * stepped gap replaces the touch gaps of its axes: the `gap` shorthand comes
 * earlier in the CSS than a touch gap of one axis, and the stepped layer comes
 * earlier than each utility, so the touch gap would keep the gap.
 */
const touchGapConflicts: Record<string, string[]> = {
	'touch-gap': [
		'touch-gap-x',
		'touch-gap-y',
		'gap',
		'gap-x',
		'gap-y',
		'density-gap',
		'density-gap-x',
		'density-gap-y',
	],
	'touch-gap-x': ['gap-x', 'density-gap-x'],
	'touch-gap-y': ['gap-y', 'density-gap-y'],
	gap: ['touch-gap', 'touch-gap-x', 'touch-gap-y'],
	'density-gap': ['touch-gap', 'touch-gap-x', 'touch-gap-y'],
	'density-gap-x': ['touch-gap-x'],
	'density-gap-y': ['touch-gap-y'],
}

/**
 * The conflicts of the stepped groups. They mirror the conflicts of
 * `tailwind-merge`, which `defaults` holds: a group that contains the plain
 * group of a property also contains its stepped group, and the stepped group of
 * a group contains what the plain group contains. A stepped group and its plain
 * group contain each other. So a later class replaces an earlier class of each
 * property that it covers, whether each class is stepped or plain.
 */
function steppedConflicts(
	defaults: Readonly<Record<string, readonly string[] | undefined>>,
): Record<string, string[]> {
	const conflicts: Record<string, string[]> = {}

	const add = (group: string, contained: readonly string[]) => {
		conflicts[group] = [...new Set([...(conflicts[group] ?? []), ...contained])]
	}

	for (const [group, contained = []] of Object.entries(defaults)) {
		const stepped = contained.flatMap((part) => steppedByPlain[part] ?? [])

		if (stepped.length > 0) add(group, stepped)

		const own = steppedByPlain[group]

		if (own) add(own, [...contained, ...stepped])
	}

	for (const { plain, stepped } of utilities) {
		add(stepped, [plain])

		add(plain, [stepped])
	}

	// `density-text` writes `line-height: var(--tw-leading, …)`, so an earlier
	// `leading-*` still sets the line height, as a title's `leading-none` does.
	// The two classes compose, so the stepped class keeps it.
	conflicts['density-text'] =
		conflicts['density-text']?.filter((group) => group !== 'leading') ?? []

	return conflicts
}

/** A class of `density-set` with the name of a custom property in its modifier. */
const DENSITY_SET = /^density-set-(\[[^\]]*\])\/\[(--[a-z0-9-]+)\]$/i

/**
 * Parses a class as `tailwind-merge` does, but gives a class of `density-set`
 * the base class of an arbitrary property: the custom property of its modifier,
 * with the list as the value. Thus its group is the group of that custom
 * property, for example `arbitrary..--gap`. Without it, `tailwind-merge` reads
 * the modifier as a postfix modifier, which is not part of the group. Then a
 * later class of a different property replaces the class. With it, a later
 * class of the same property replaces the class, and a class of a different
 * property does not. `tailwind-merge` marks this hook as experimental, so a
 * minor release can change it. The `density-set` cases of `cn.test.ts` then
 * fail.
 */
function parseClassName({
	className,
	parseClassName: parse,
}: ExperimentalParseClassNameParam): ExperimentalParsedClassName {
	const parsed = parse(className)

	const match = DENSITY_SET.exec(parsed.baseClassName)

	if (!match) return parsed

	return {
		...parsed,
		baseClassName: `[${match[2]}:${match[1]}]`,
		maybePostfixModifierPosition: undefined,
	}
}

/**
 * `tailwind-merge` extended with the density utilities of
 * `core/density/utility-table.ts`: the stepped utilities and the ring
 * utilities. A later class replaces an earlier class of each property that it covers,
 * whether each class is stepped, plain, or a ring form. A class of
 * `density-set` has the group of its custom property (`parseClassName`).
 * Shared by `cn` and the recipe engine.
 *
 * The stepped conflicts join the config that `tailwind-merge` builds on the
 * first merge, so the default config is built once, and not at module load.
 */
export const twMerge = extendTailwindMerge<SteppedGroup>(
	{
		experimentalParseClassName: parseClassName,
		extend: { classGroups },
	},
	(config) => {
		const groups: Record<string, readonly string[] | undefined> = config.conflictingClassGroups

		for (const [group, contained] of Object.entries(steppedConflicts(groups))) {
			groups[group] = [...(groups[group] ?? []), ...contained]
		}

		for (const [group, contained] of Object.entries(touchGapConflicts)) {
			groups[group] = [...(groups[group] ?? []), ...contained]
		}

		return config
	},
)
