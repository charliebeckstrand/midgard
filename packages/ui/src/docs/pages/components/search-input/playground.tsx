import type { SearchInputProps } from 'ui/search-input'
import { SearchInput } from 'ui/search-input'

export default function SearchInputPlayground(props: SearchInputProps) {
	return (
		<SearchInput
			aria-label="Search projects"
			placeholder="Search projects"
			defaultValue="Roadmap"
			{...props}
		/>
	)
}
