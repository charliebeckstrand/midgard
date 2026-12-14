import { ChevronDown } from 'lucide-react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/collapse'
import { Icon } from '../icon'

/** Props for {@link CollapseIndicator}. */
export type CollapseIndicatorProps = {
	className?: string
}

/**
 * The chevron of a {@link CollapseTrigger}, as the chevron of an
 * `AccordionTrigger`. It points down while the panel is closed, and up while
 * the panel is open. Its half turn takes the duration and the curve of the
 * `fade` and `slide` panel motion, also when `animate` is `false`. The chevron
 * is decorative: the trigger tells assistive technology the state through
 * `aria-expanded`.
 *
 * @remarks
 * Put it in a `CollapseTrigger`. The chevron reads the `aria-expanded` of the
 * trigger through CSS, so outside a trigger it does not turn. Static leaf:
 * renders in React Server Components.
 *
 * @see {@link Collapse}
 */
export function CollapseIndicator({ className }: CollapseIndicatorProps) {
	return <Icon icon={ChevronDown} className={cn(k().indicator, className)} />
}
