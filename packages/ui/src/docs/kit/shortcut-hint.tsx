import { cn } from '../../core/cn.ts'
import { useApplePlatform } from '../../hooks/use-apple-platform.ts'

/** Props for {@link ShortcutHint}. */
export type ShortcutHintProps = {
	/** The key after the modifier, such as "J" for a `$mod+KeyJ` binding. */
	keyName: string
}

/**
 * The key of a `$mod` shortcut: ⌘ and the key on Apple platforms, ⌃ (Control)
 * and the key elsewhere. It follows the `$mod` rule of tinykeys, which binds the
 * key. Each modifier is one glyph, so the key is about as wide as its text on
 * each platform. The build writes the two texts in one grid cell and shows ⌘.
 * On other platforms, the root class of the docs server shows ⌃ from the first
 * paint (`shortcut-marks.ts`), and the client shows ⌃ after the
 * hydration, also with no root class. The cell has the width of the wider text
 * on each platform, so the key keeps its size (CONVENTIONS §3.13). Put it in a
 * `Kbd`.
 */
export function ShortcutHint({ keyName }: ShortcutHintProps) {
	const apple = useApplePlatform()

	return (
		<span className="inline-grid justify-items-center">
			<span
				className={cn(
					'col-start-1 row-start-1 [:root.docs-mod-control_&]:invisible',
					!apple && 'invisible',
				)}
			>
				⌘{keyName}
			</span>
			<span
				className={cn(
					'col-start-1 row-start-1 [:root.docs-mod-control_&]:visible',
					apple && 'invisible',
				)}
			>
				⌃{keyName}
			</span>
		</span>
	)
}
