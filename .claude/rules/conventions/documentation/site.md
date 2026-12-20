---
paths:
  - "packages/ui/src/docs/**"
---

## 13. Docs site

13.1 The docs site of `ui` (`packages/ui/src/docs`) follows [STE.md](../../../../STE.md) where a rule fits a label.

13.2 Write each title, label, heading, tab, button, column header, and badge in sentence case: "Column manager", not "Column Manager".

13.3 End a full sentence with a period, and do not end a fragment with one.
A confirm title is a question: "Delete the report?".
Do not use an em dash or an exclamation mark in visible text.

13.4 Address the reader as "you", never "we", and start an instruction with its verb, in 20 words or fewer.
A validation message is an instruction: "Enter a name.", not "A name is required".

13.5 A page name is the name of its component, and an example title comes from the file name of the example.
Name an example file for the feature that it shows: a state (`read-only`), an added part (`with-icon`), or a placement (`in-a-form`).

13.6 A demo that shows a value writes `Value:` and the value, or `Empty`.
A demo that shows the last event writes `Last` and the name of the event, such as `Last result:` or `Last command:`.
Then it writes the event, or `None`.

13.7 The data of a demo holds a date as a `Date` and an amount as a number.
The demo formats both at render, after hydration (§3.13).

13.8 Demo data comes from the domain modules in `src/docs/data`, so each page shows the same people, orders, and places.
Names, brands, and places are fictional, and each proper noun or code is marked with `names`.
Write text that the domain can hold, not filler, and give a grid demo that selects rows a `rowLabel` (`grid-row-label-boundary.test.ts`).
An `aria-label` names the content, not the demo, and a demo gives at most one short instruction, with `PointerHint` or `ShortcutHint` where they apply.

13.9 For each idea, use the word in the second column, not the words in the last column.
The table covers visible text, the catalogs of `ui` and `shared`, and the prose of TSDoc (`catalog-wording-boundary.test.ts`):

| Idea | Word | Not |
|---|---|---|
| Take one option of a control | Select | Choose, Pick |
| Take an item out of a list or a group | Remove | Delete |
| Destroy an item | Delete | Remove |
| Stop an action and keep the state | Cancel | Abort |
| Shut a panel or a dialog | Close | Dismiss |
| Start or end a session | Sign in, Sign out | Log in, Log out, Login |
| An email address | Email | E-mail, Mail |
| The agreement of a service | Terms of service | Terms and conditions |
| A prop that gets a value | takes | accepts |
| No value in a value readout | Empty | None |
| No event before the first one | None | Empty |
| The opening of an event prop in TSDoc | Fires when | Called when, Runs when, Invoked when |
| The opening of a boolean prop in TSDoc | A verb in the third person that says what `true` does, such as "Shows" | Whether, Show |

13.10 The API reference shows the TSDoc of `ui`, which stays English in each language, with `lang="en"`.
The props of one idea use one wording in each component, and the kit text uses the same words.

13.11 The text of a demo shows in the language of the reader, so a demo holds plain literals, not messages.
Take a word of the demo data from `words`.
The docs have a source catalog, `src/docs/lang/en.json`, only when they have a translation; then run `pnpm intl` when you add or change a demo text.
`demo-text-boundary.test.ts` and `docs-intl-catalog-boundary.test.ts` hold the rules, and their headers give the places of a text.

13.12 In a demo, the body text under a title is `<Text tone="muted">`.

13.13 The docs app uses React, Vite, TypeScript, and CSS as they are, with as few parts as possible.
Make it fast through correct code, not through a trick.
A link with `blocking="render"`, a `rel="expect"` link, and a script before the paint are tricks.
A plain stylesheet link is CSS as it is, so a page can link its critical CSS.
Each language that a fence names is in the Shiki set (`shiki-set-boundary.test.ts`).

13.14 A component page lists the Playground first, then the features, then the states, and the API table last.
The states come in this order: Controlled, Disabled, a disabled part, Read-only, Validation, In a form.
A state example is the playground instance with the state and nothing more; Controlled shows in `ExampleControlled`, and Disabled and Read-only in `ExampleState`.
A component page shows no Skeleton and no Glass example.
`demo-order-boundary.test.ts` and `state-presence-boundary.test.ts` hold the rules.

13.15 An example shows one case of one feature, at fixed props, with no control whose only job is to drive the demo.
A value that the reader must drive goes in the `controls` of `Example`, and the frame gives Reset and Replay (`demo-remount-boundary.test.ts`).

13.16 A chart in a chat demo that keeps its aspect ratio is in a `ResizablePanel` (`chat-chart-frame-boundary.test.ts`).
