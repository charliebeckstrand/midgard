# Workflow: the base branch

Load this part before you merge the base branch into a pushed branch.

1. Merge the base branch in only to resolve a conflict, or to get a fix that the branch needs (CLAUDE.md §4.1).
   An example is a fix to CI or to the gate.
   The merge of a pull request does not require an up-to-date branch ([`.github/workflows/README.md`](../../../.github/workflows/README.md)).
2. To find a conflict, fetch the base branch.
   Then run `git merge-tree --write-tree origin/<base> HEAD`, which changes no file.
3. Each push of a merge commit runs the gate and all of CI again.
