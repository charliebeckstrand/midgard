import {
	Blocks,
	GapHorizontal,
	LayoutDashboard,
	type LucideIcon,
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

/**
 * The tint of the icon of each section, by its folder, in the light theme and
 * the dark theme. Each section has its own color. The search gives a tab and an
 * API reference other colors.
 */
const SECTION_TINT: Readonly<Record<string, string>> = {
	components: 'bg-blue-500/12 text-blue-600 dark:bg-blue-400/15 dark:text-blue-300',
	modules: 'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/15 dark:text-emerald-300',
	layouts: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
	structure: 'bg-rose-500/12 text-rose-600 dark:bg-rose-400/15 dark:text-rose-300',
	primitives: 'bg-lime-500/15 text-lime-700 dark:bg-lime-400/15 dark:text-lime-300',
	providers: 'bg-fuchsia-500/12 text-fuchsia-600 dark:bg-fuchsia-400/15 dark:text-fuchsia-300',
}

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

/** The tinted icon of a section, by its folder. A section with no icon shows the icon of the components. */
export function SectionIcon({ section }: { section: string }) {
	return (
		<IconTile
			icon={SECTION_ICON[section] ?? Shapes}
			tint={SECTION_TINT[section] ?? SECTION_TINT.components ?? ''}
		/>
	)
}
