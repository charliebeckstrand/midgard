'use client'

import { CornerDownLeft } from 'lucide-react'
import type { PolymorphicProps } from '../../primitives/polymorphic'
import { k } from '../../recipes/kata/button-reveal'
import { Icon } from '../icon'
import { Kbd } from '../kbd'
import { Button } from './button'

/** Props for {@link ButtonReveal}: the props of a {@link Button}, less its look. @internal */
export type ButtonRevealProps = PolymorphicProps<'button', 'color' | 'className'>

/**
 * A button or a link of a layout for a keyboard, visible only with the focus.
 * It then floats at the top center of the viewport.
 *
 * @internal
 */
export function ButtonReveal(props: ButtonRevealProps) {
	return (
		<Button
			{...props}
			variant="plain"
			color="inherit"
			// The key tells the reader to press Enter. Its icon is decorative, so
			// the name of the button stays its text.
			suffix={
				<Kbd>
					<Icon icon={CornerDownLeft} />
				</Kbd>
			}
			className={k().base}
		/>
	)
}
