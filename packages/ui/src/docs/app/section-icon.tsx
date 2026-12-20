import type { LucideIcon } from 'lucide-react'
import {
	Blocks,
	GapHorizontal,
	LayoutDashboard,
	Shapes,
	SquareDashed,
	Workflow,
} from 'lucide-react'
import { Icon } from 'ui/icon'

// The icon of each section of the docs. The sidebar shows it next to the title
// of a section, and the search shows it on each page of the section.

/** The icon of each section of the docs, by its folder. */
const SECTION_ICON: Readonly<Record<string, LucideIcon>> = {
	components: Shapes,
	modules: Blocks,
	layouts: LayoutDashboard,
	structure: SquareDashed,
	primitives: GapHorizontal,
	providers: Workflow,
}

/** The tint of an icon of a section: the color of the glyph, and the wash of its tile. */
export type SectionTint = { ink: string; wash: string }

/** The tint of the components, which a section with no tint also has. */
const COMPONENTS_TINT: SectionTint = {
	ink: 'text-blue-600 dark:text-blue-300',
	wash: 'bg-blue-500/12 dark:bg-blue-400/15',
}

/**
 * The tint of the icon of each section, by its folder, in the light theme and
 * the dark theme. Each section has its own color. The search gives a tab and an
 * API reference other colors.
 */
const SECTION_TINT: Readonly<Record<string, SectionTint>> = {
	components: COMPONENTS_TINT,
	modules: {
		ink: 'text-emerald-600 dark:text-emerald-300',
		wash: 'bg-emerald-500/12 dark:bg-emerald-400/15',
	},
	layouts: {
		ink: 'text-amber-700 dark:text-amber-300',
		wash: 'bg-amber-500/15 dark:bg-amber-400/15',
	},
	structure: {
		ink: 'text-rose-600 dark:text-rose-300',
		wash: 'bg-rose-500/12 dark:bg-rose-400/15',
	},
	primitives: {
		ink: 'text-lime-700 dark:text-lime-300',
		wash: 'bg-lime-500/15 dark:bg-lime-400/15',
	},
	providers: {
		ink: 'text-fuchsia-600 dark:text-fuchsia-300',
		wash: 'bg-fuchsia-500/12 dark:bg-fuchsia-400/15',
	},
}

/** The icon of a section, by its folder. A section with no icon has the icon of the components. */
export const sectionIcon = (section: string): LucideIcon => SECTION_ICON[section] ?? Shapes

/** The tint of a section, by its folder. A section with no tint has the tint of the components. */
export const sectionTint = (section: string): SectionTint =>
	SECTION_TINT[section] ?? COMPONENTS_TINT

/** A tinted tile that holds an icon. The icon has no text, so the tile is hidden from a screen reader. */
export function IconTile({ icon, tint }: { icon: LucideIcon; tint: string }) {
	return (
		<span
			aria-hidden
			className={`flex size-7 shrink-0 items-center justify-center rounded-md ${tint}`}
		>
			<Icon icon={icon} />
		</span>
	)
}

/** The tinted icon of a section, by its folder. */
export function SectionIcon({ section }: { section: string }) {
	const { ink, wash } = sectionTint(section)

	return <IconTile icon={sectionIcon(section)} tint={`${ink} ${wash}`} />
}
