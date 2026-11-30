import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
	Pagination,
	PaginationGap,
	PaginationList,
	PaginationNext,
	PaginationPage,
	PaginationPrevious,
	type PaginationProps,
} from 'ui/pagination'
import { getVisiblePages } from '../../../../modules/grid/engine/grid-pagination-utilities.ts'

const TOTAL_PAGES = 10

export default function PaginationPlayground(props: PaginationProps) {
	const [page, setPage] = useState(1)

	const visible = getVisiblePages(page, TOTAL_PAGES)

	const currentRef = useRef<HTMLButtonElement>(null)

	// A step onto the first or the last page disables the button that was pressed,
	// so the focus moves to the current page.
	const step = (next: number) => {
		flushSync(() => setPage(next))

		if (next === 1 || next === TOTAL_PAGES) currentRef.current?.focus()
	}

	return (
		<Pagination {...props}>
			<PaginationPrevious onClick={() => step(page - 1)} disabled={page === 1} />
			<PaginationList>
				{visible.map((item) =>
					typeof item === 'string' ? (
						<PaginationGap key={item} />
					) : (
						<PaginationPage
							key={item}
							ref={item === page ? currentRef : undefined}
							current={item === page}
							onClick={() => setPage(item)}
						>
							{item}
						</PaginationPage>
					),
				)}
			</PaginationList>
			<PaginationNext onClick={() => step(page + 1)} disabled={page === TOTAL_PAGES} />
		</Pagination>
	)
}
