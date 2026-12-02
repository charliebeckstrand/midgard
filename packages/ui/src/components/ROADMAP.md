# Components roadmap

> **Goal: small, clear work on the components, one pull request each.**
> Each item names its proof.

## Next

1. **DatePicker: unavailable days.**
   `Calendar` takes `isDayDisabled`, but `DatePicker` does not give it to its calendar.
   Add the prop to `DatePicker`, and pass it through.
   Prove that a disabled day takes no selection in `date-picker.test.tsx`.

2. **CopyButton: a failure state.**
   The TSDoc of `copy-button/copy-button.tsx` says that the rest glyph means both "not copied yet" and "copy failed".
   Give `useCopyButtonState` a `failed` state that holds for the `timeout`, with its own glyph and a name from the catalog.
   Prove the state with a clipboard that refuses the write.

3. **AvatarGroup: an overflow count.**
   The TSDoc of `AvatarGroup` tells the consumer to append `<Avatar initials="+N" alt="N more" />` by hand, so the name is outside the catalog.
   Add a `max` prop that shows the first avatars and one count, with its name from the catalog.
   Prove the count and its name in `avatar.test.tsx`.

4. **Combobox: a loading state.**
   A `Combobox` that waits for its options shows "No results", because it has no `loading` prop.
   Add `loading`, which shows a busy row from the catalog in place of the empty text and sets `aria-busy` on the list.
   Prove it in `combobox.test.tsx`.

5. **Button: a warning for an icon-only button with no name.**
   `button/button.tsx` knows when a button has no text label (`hasLabel`).
   It does not warn when such a button also has no `aria-label` and no `aria-labelledby`.
   Add a `useDevWarning` for that case, and prove it in `button.test.tsx`.

6. **Corpus: a subject for each barreled component.**
   The corpus in `__tests__/a11y/cases` has no subject for `Swatch`, `DateTime`, `CodeBlock`, `AvatarGroup`, `TableEmpty`, or `TableLoading`.
   The axe baseline and the sweeps thus never render them.
   Add a subject for each.
