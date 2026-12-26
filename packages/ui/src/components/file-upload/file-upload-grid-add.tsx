'use client'

import { ImagePlus } from 'lucide-react'
import type { RefObject } from 'react'
import { useId } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { IntlMessage } from '../../primitives/intl'
import { k } from '../../recipes/kata/file-upload'
import { invalidAttrs } from '../../utilities/invalid-attrs'
import { Button } from '../button'
import { lockedProps } from '../button/button-constants'
import { Icon } from '../icon'
import { fileUploadMessages } from './file-upload-messages'
import type { FileUploadRenderState } from './use-file-upload-state'

/** Props for {@link FileUploadGridAdd}. @internal */
type FileUploadGridAddProps = {
	/** Whether the grid has no photo. The button is then a wide drop zone. */
	empty: boolean
	state: FileUploadRenderState
	ref: RefObject<HTMLButtonElement | null>
}

/**
 * The button of a `FileUploadGrid` that opens the picker. It is a wide drop zone
 * while the grid is empty, and a `Button` below the photos after that. In a Field with a Label, its name is the Label and then
 * its own text.
 *
 * @internal
 */
export function FileUploadGridAdd({ empty, state, ref }: FileUploadGridAddProps) {
	const { control, describedBy, disabled, readOnly, invalid, openPicker, dragOver } = state

	const id = useId()

	const props = {
		ref,
		id,
		type: 'button',
		'aria-labelledby': control?.labelledBy ? `${control.labelledBy} ${id}` : undefined,
		'aria-describedby': describedBy,
		disabled,
		...invalidAttrs(invalid),
		onClick: openPicker,
		...(readOnly && lockedProps),
	} as const

	if (!empty) {
		return (
			<Button {...props} variant="outline">
				<Icon icon={ImagePlus} />
				<IntlMessage message={fileUploadMessages.addPhotos} />
			</Button>
		)
	}

	return (
		<button
			{...props}
			data-drag-over={dataAttr(dragOver)}
			className={cn(k.zone, k.dropzone, 'h-40 w-full')}
		>
			<Icon icon={ImagePlus} size="lg" className={k.icon} />
			<span className={cn('block pointer-coarse:hidden', k.label)}>
				<IntlMessage message={fileUploadMessages.photosClick} />
			</span>
			<span className={cn('hidden pointer-coarse:block', k.label)}>
				<IntlMessage message={fileUploadMessages.photosTap} />
			</span>
		</button>
	)
}
