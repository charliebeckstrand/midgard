'use client'

import { ImagePlus } from 'lucide-react'
import type { RefObject } from 'react'
import { useId } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { IntlMessage } from '../../primitives/intl'
import { k } from '../../recipes/kata/file-upload'
import { invalidAttrs } from '../../utilities/invalid-attrs'
import { lockedProps } from '../button/button-constants'
import { Icon } from '../icon'
import { fileUploadMessages } from './file-upload-messages'
import type { FileUploadRenderState } from './use-file-upload-state'

/** Props for {@link FileUploadGridAdd}. @internal */
type FileUploadGridAddProps = {
	/** Whether the grid has no photo. The button is then a wide drop zone, and else a tile. */
	empty: boolean
	state: FileUploadRenderState
	ref: RefObject<HTMLButtonElement | null>
}

/**
 * The button of a `FileUploadGrid` that opens the picker. It shows the drag of a
 * file over the grid. In a Field with a Label, its name is the Label and then
 * its own text.
 *
 * @internal
 */
export function FileUploadGridAdd({ empty, state, ref }: FileUploadGridAddProps) {
	const { control, describedBy, disabled, readOnly, invalid, openPicker, dragOver } = state

	const id = useId()

	return (
		<button
			ref={ref}
			id={id}
			type="button"
			aria-labelledby={control?.labelledBy ? `${control.labelledBy} ${id}` : undefined}
			aria-describedby={describedBy}
			data-drag-over={dataAttr(dragOver)}
			disabled={disabled}
			{...invalidAttrs(invalid)}
			onClick={openPicker}
			className={cn(k.zone, k.dropzone, empty ? 'h-40 w-full' : k.tile.add)}
			{...(readOnly && lockedProps)}
		>
			<Icon icon={ImagePlus} size={empty ? 'lg' : undefined} className={k.icon} />
			{empty ? (
				<>
					<span className={cn('block pointer-coarse:hidden', k.label)}>
						<IntlMessage message={fileUploadMessages.photosClick} />
					</span>
					<span className={cn('hidden pointer-coarse:block', k.label)}>
						<IntlMessage message={fileUploadMessages.photosTap} />
					</span>
				</>
			) : (
				<span className={cn(k.label)}>
					<IntlMessage message={fileUploadMessages.addPhotos} />
				</span>
			)}
		</button>
	)
}
