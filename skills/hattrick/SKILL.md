---
name: hattrick
description: "Test several finished branches of one repository once, joined in a scratch worktree, instead of one test run after another. Checks which branches fit together, does one build and one test pass, shows that the new tests fail on the base branch, writes the results per branch, and names the branch at fault when something fails. Use when two or more branches, tickets or coding agents of the same repository wait for tests, when a build queue or a CI runner is the bottleneck, or when the user says \"/hattrick\", \"test them together\", \"run the tests once for all of them\", \"le unim și le testăm o dată\". Not for one branch alone, and not for branches of different repositories."
license: MIT
compatibility: Any coding agent with a shell. Git 2.38 or later for the conflict check. Uses the project's own build and test commands; no other tools, network or MCP required.
---

# Hattrick: several goals in one match

Three branches that wait for tests mean three waits, three builds and three test runs. Joined, they
need one of each. Every branch stays a goal of its own; the expensive part, the tests, is one match.

**The rule: work apart, test together, release together.** Each branch keeps its own pull request
and its own review. Only the test run, and later the release, are shared.

## When to join

Join branches when all of these hold:

- They are in the same repository, start from the same base branch, and their code is written.
- They merge without a conflict in code. A conflict in a README or a changelog does not count.
- Nobody will change them until the result is there.

Leave a branch out when it:

- does not compile, or waits for a decision that may change its code;
- must go out alone and at once, such as an urgent fix;
- belongs to somebody else, a person or another agent session, who has not agreed.

## Hard rules

- **Never push the join**, and never merge it into one of the branches. It exists only for the test.
- **Never skip, weaken or give more time to a test** so that the joined run passes.
- **Stop only what you started.** On a shared machine, cancel your own waiting jobs by their exact
  process or run id. Never stop or reorder the jobs of others.
- **A result counts only for the commits that were joined.** When a branch changes its code
  afterwards, its tests run again.
- **Do not merge, release or delete a branch** unless the user asked for that.

## Steps

1. **List what waits:** branch, exact commit, and the command that tests it. Read the project's own
   instructions (`AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`) for how it builds and tests. When the
   machine has a build queue, use it.
2. **Check that the branches fit**, for each pair:

   ```bash
   git merge-tree --write-tree --name-only <commit-a> <commit-b>
   ```

   Exit code 0 means no conflict. With exit code 1, the lines after the first one, up to the empty
   line, are the files in conflict.
3. **Join the exact commits in a scratch worktree**, on no branch:

   ```bash
   git worktree add --detach <scratch-folder> <commit-a>
   git -C <scratch-folder> merge --no-edit <commit-b>
   ```

   Merge the next ones in the same way. For a conflict in a document, any resolution will do here.
4. **Take one place in the queue.** Use the job of yours that has waited longest for the joined run,
   and cancel your other ones.
5. **Build once, then run in this order**, so that the most important answers come first:
   1. the new and changed tests of every branch;
   2. the existing tests of the code that the branches touch, each once.
6. **Show that the new tests can fail.** Put the test files of the join on the code of the base
   branch, build once, and run the new tests. A new test that passes there proves nothing about the
   change, unless it guards behaviour that must stay the same: say so for each one.
7. **Optional, for risky code: remove the guards in batches.** Take out several checks at once when
   each breaks a different test. Before the run, write down which removal must break which test.
   Otherwise the batch proves nothing.
8. **Write the results per branch:** the joined commits, the exact commands, the counts, and what did
   not run. Each pull request gets its own part and says that the tests ran on the joined code.
9. **Remove the scratch worktree** that you made, once nobody needs it.

Tests of code that no branch touches can wait for the full run before the release.

## When something fails

1. Run only the failing test on each branch alone. That names the branch.
2. When it passes on each branch alone, the join breaks it: the two changes do not fit together, even
   without a conflict in Git. Tell both authors. It would have broken the base branch after the
   second merge.
3. When it fails on the base branch too, it is older than all of them. Report it, and do not blame a
   branch.
4. Take the branch at fault out and let the others go on. Do not hold them back for it.

## Release together

Merge the finished branches first, then release them in one version, so that the full test suite runs
once instead of once per branch. Run it on the exact commit that will be released, and publish only
after it passes. When the base branch moves in between, the result no longer counts.

Before a shared library raises a version that its users limit, look at the version ranges of every
project that uses it. Otherwise one release forces a second one in each of them.

## Report

Answer in the user's language, in a few lines: which branches were joined, what ran and how it ended,
which branch has a problem, and what did not run. Never report a test as passed that did not run.
