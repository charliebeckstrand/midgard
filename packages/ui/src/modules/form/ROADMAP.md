# Form roadmap

> **Goal: small, clear work on the form, one pull request each.**
> Each item names its proof.

## Next

1. **A keystroke bench.**
   No bench measures the form.
   Under `validateOn: 'touched'`, each keystroke runs the validator of each touched field.
   Add a bench that types into one field of a form with many touched fields, so a later change has a number to compare.
