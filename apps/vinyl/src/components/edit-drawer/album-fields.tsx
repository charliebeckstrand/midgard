import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Listbox, ListboxLabel, ListboxOption } from 'ui/listbox'
import { useFormValue } from 'ui/modules/form'
import { Columns, ColumnsItem } from 'ui/structure/columns'
import { TagInput } from 'ui/tag-input'
import type { VinylRecord } from '../../types'
import { VinylDisc } from '../vinyl-disc'

type Format = NonNullable<VinylRecord['format']>

const FORMATS: Readonly<Record<Format, string>> = {
	'12-inch': '12-inch',
	'10-inch': '10-inch',
	'7-inch': '7-inch',
	other: 'Other',
}

const FORMAT_NAMES = Object.entries(FORMATS) as [Format, string][]

/** The most genres of a record. Mimir refuses more. */
const MAX_GENRES = 30

/** The color of the vinyl in words, with a disc that shows how the app reads them. */
function ColorField() {
	const { value: color } = useFormValue<string>('color')

	return (
		<Field name="color">
			<Label>Color</Label>
			<Input
				placeholder="Clear with red splatter"
				prefix={<VinylDisc note={color} className="size-6" />}
			/>
		</Field>
	)
}

/** The fields about the album and the pressing, which the catalog fills for a record that came from it. */
export function AlbumFields() {
	return (
		<Columns columns={{ initial: 2, lg: 4 }} gap="xl" align="start">
			<ColumnsItem span={2}>
				<Field name="title" required>
					<Label>Title</Label>
					<Input />
				</Field>
			</ColumnsItem>

			<ColumnsItem span={2}>
				<Field name="artist" required>
					<Label>Artist</Label>
					<Input />
				</Field>
			</ColumnsItem>

			<ColumnsItem span={2}>
				<ColorField />
			</ColumnsItem>

			<Field name="year">
				<Label>Year</Label>
				<Input inputMode="numeric" maxLength={4} />
			</Field>

			<Field name="format">
				<Label>Format</Label>

				<Listbox<Format> placeholder="Not set" clearable displayValue={(format) => FORMATS[format]}>
					{FORMAT_NAMES.map(([format, formatName]) => (
						<ListboxOption key={format} value={format}>
							<ListboxLabel>{formatName}</ListboxLabel>
						</ListboxOption>
					))}
				</Listbox>
			</Field>

			<Field name="label">
				<Label>Label</Label>
				<Input />
			</Field>

			<Field name="catalogNumber">
				<Label>Number</Label>
				<Input />
			</Field>

			<ColumnsItem span={2}>
				<Field name="barcode">
					<Label>Barcode</Label>
					<Input inputMode="numeric" />
				</Field>
			</ColumnsItem>

			<ColumnsItem span={2}>
				<Field name="genres">
					<Label>Genres</Label>
					<TagInput max={MAX_GENRES} wrap />
				</Field>
			</ColumnsItem>

			<ColumnsItem span={2}>
				<Field name="pressing">
					<Label>Note</Label>
					<Input />
				</Field>
			</ColumnsItem>
		</Columns>
	)
}
