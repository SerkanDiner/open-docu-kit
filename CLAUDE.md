# Claude Code

The rules for every coding agent are in AGENTS.md; Claude Code follows them too:

@AGENTS.md

The rule most often needed when finishing work:

- Before opening a pull request, and again before merging it, rebase the branch onto the latest `main`
  (`git fetch origin && git rebase origin/main`); never merge `main` into a branch.
- Merge pull requests with a squash merge only: `gh pr merge N --squash`. One commit on `main` per pull request.
- Push a rebased branch with `git push --force-with-lease`, never a plain `--force`.
