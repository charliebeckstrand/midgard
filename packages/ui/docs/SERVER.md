# Server

> **Quick-glance index of `ui/server`.**
> Plain TypeScript functions that run on a server and render no React.
> `server-graph-boundary.test.ts` holds the rule.
> Code that waits for hydration in the browser is in `ui/hooks`.

```ts
import { markRoot, rootMarks } from 'ui/server'
```

## Stored settings on the root element

| Export | Summary |
|---|---|
| `rootMarks` | The classes of the root element for the stored settings of the reader in a `Cookie` header. |
| `markRoot` | Writes `RootMarks` on the opening tag of the root element of an HTML string. |
| `hasRootTag` | Whether an HTML string holds the whole opening tag of the root element. |
| `RootMarks` *(type)* | The classes that `rootMarks` gives. |

## Date text

| Export | Summary |
|---|---|
| `formatDateText` | Writes the text of a date, or of a span of dates, on the server in a set time zone. |
| `DateText` *(type)* | An instant or a span, its locale, and the text that the server wrote for it. `DateTime` takes it as its `value`, and `DatePicker` as its `dateText`. |
| `formatTimeAgoText` | Writes the relative text of an instant at the clock of the server, with the texts that hold its width. |
| `TimeAgoText` *(type)* | An instant, its locale, its relative text, and the texts of its sizer. `TimeAgo` takes it as its `value`. |

## Currency text

| Export | Summary |
|---|---|
| `formatCurrencyText` | Writes the symbol of a currency and its slot on the server, in a locale. |
| `CurrencyText` *(type)* | A currency, a locale, and the affix that the server wrote for them. `CurrencyInput` takes it as its `currencyText`. |

## PDF page size

| Export | Summary |
|---|---|
| `readPdfPageSize` | Reads the size of a page of a PDF file in points, with pdf.js. `PdfViewer` takes it as its `pageSize`, so its first paint has the box of the page. |
