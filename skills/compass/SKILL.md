---
name: compass
description: Short orientation at the start or in the middle of a coding session. It says where we are, what we have and what comes next, and the user does not have to explain anything. It reads the conversation first, then live read-only state - the git branch and its commits, the open merge or pull request with its checks and unresolved threads, the Jira ticket with its subtasks, and any background job that still runs. It answers in about 150 words in a fixed shape - a Where we are table with one row per work item and its state (done, in progress or waiting), a What I propose next table of one to three steps, and one question that starts the next step. On a repeat call, only what changed. It writes in the user's language, with Simplified Technical English rules. Strictly read-only. Use when the user says "/compass", "where are we", "status", "recap", "what's next", "where did we stop", "in short words", "unde suntem", "ce avem", "ce urmează", "unde am rămas", or opens a session and asks for orientation.
---

# compass: where we are, what we have, what comes next

This skill replaces the question "so where are we, what do we have and what do we do next, in short
words". The user usually gives no argument. Answer at once. Do not ask the user anything before the
answer.

## Hard rules

- **Read-only.** No commit, stage, stash, checkout, push, `git fetch`, build, test or file edit. No
  write to the merge or pull request, and no write to the tracker. Do not start, stop or wait for a
  background job. Report and propose, nothing else.
- **Never print a token.** `scripts/state.py` reads them from the environment and never prints them.
- **Scoped commands only.** Do not run a search over the whole repository; on a large one it times out.
- **Skip silently.** When a token is missing or a call fails, drop that source. Do not mention the
  failure.
- **Style override.** This answer ignores every compression style the session uses.

## 1. Sources, in this order

1. **The conversation is the main source.** Collect what we did in this session, what is still open,
   what the user decided and what the user refused. The conversation wins, except where live state
   proves a fact: a commit exists, a pipeline is red.
2. **Git**, in the current directory, and in every worktree the conversation names.
3. **The merge or pull request** of the branch: GitLab through its REST API, GitHub through `gh`.
4. **The Jira ticket** of the branch, with its subtasks. When the branch names a subtask, the script
   shows the subtask's parent.
5. **Background jobs of this session.** Take them from the conversation. A background shell or agent
   with no completion notice yet still runs. A notice that shows a failure or a stop is a blocker.

Read sources 2 to 4 with one call, where `<skill-dir>` is the directory that holds this file:

```bash
python3 <skill-dir>/scripts/state.py [<worktree path> ...]
```

The script finds everything else itself:

| Source | How the script finds it |
|---|---|
| Target branch | The target of the open merge or pull request, else `origin/HEAD`, else `main`. |
| GitLab | The host and project path of `origin`, with `GITLAB_TOKEN`. |
| GitHub | `gh pr list` and `gh api graphql`, with the `gh` login. |
| Jira ticket | A key in the branch name (`feature/ABC-12`). Else the branch's trailing number with the project prefix found in its commits or in the request title (`feature/me/12` and a commit `ABC-13 ...` give `ABC-12`). Else the first key in the commits. |
| Jira access | `JIRA_BASE` with `JIRA_TOKEN` (Server or Data Center, Bearer), or `JIRA_EMAIL` with `JIRA_TOKEN` (Cloud, Basic). `JIRA_TOKEN_CMD`, when set, is a command that prints a fresh token. |

Read the output with these rules:

- `WARNING: the upstream is the target branch` is a blocker: a bare `git push` would land on the
  target branch.
- Mention uncommitted files only when they belong to the current work. Ignore build caches and
  crash dumps.
- Failed or cancelled checks are a blocker. Running checks are a fact for "Where we are".
- Unresolved threads are a next step, not a blocker.

## 2. Output

Write in the user's language. Name the headings and the columns in that language too:

| Part | English | Romanian |
|---|---|---|
| First table | Where we are | Unde suntem |
| Its columns | What · Ticket · State | Ce · Tichet · Unde suntem |
| Second table | What I propose next | Ce propun mai departe |
| Its columns | Step · What | Pas · Ce |

Use exactly this shape:

1. **Blocker first, only if one exists.** A red pipeline, a failing test, a stopped background job, or
   a decision only the user can take. One bold line of one or two sentences, before the tables.
2. **Fresh session.** If the conversation has no earlier work, add one short line: "New session: I
   read the state from git, the request and the tracker."
3. **Where we are.** A bold heading line, then a table with three columns:
   - **What:** the work item in plain words.
   - **Ticket:** the ticket key, or the merge or pull request. Write `-` when there is none.
   - **State:** one short sentence that starts with a mark: ✅ done, ⏳ in progress or 🕓 waiting.

   Put one row per work item of this session: finished items first, then in progress, then waiting.
   A single item still gets a one-row table. Describe behaviour in plain words: what the user or the
   product now does. Ticket keys are fine. Class names and file names are not.
4. **What I propose next.** A bold heading line, then a table with the columns Step and What. One to
   three rows, the recommended step first.
5. **Last line.** One question that asks to start step 1, for example "Shall I open the merge request?".

Budget: the text in the table cells stays at about 150 words in total. Each cell is one short sentence.

### A repeat call

When the conversation already holds an earlier compass answer, that answer is the baseline. The
first call of a conversation has no baseline and covers the whole work of the session.

On a repeat call, show only what changed since the baseline, plus what is still open:

- Rows that became ✅ since the baseline.
- Every ⏳ and 🕓 row, with its current state.
- New work items that started after the baseline.

A row that was already ✅ in the baseline does not appear again. In its place, add one short line
under the table: "Done earlier and already shown: N items." In Romanian: "Gata mai devreme,
deja arătate: N." Here N counts the rows left out.

When nothing changed since the baseline, say so in one line, then show the open rows. "What I
propose next" is computed fresh, as on the first call.

## 3. Style

Apply the ASD-STE100 (Simplified Technical English) rules, in any language:

- One idea per sentence. At most 20 words per sentence.
- Active voice, with the actor named. Simple words and simple tenses.
- No filler, no pleasantries, no recap of the answer at the end.
- No file paths or class names, unless one is load-bearing.
- About 150 words in total, most of them in the table cells.
- Use the language's correct diacritics.

## 4. Reference: the target tone

Copy the tone and the density of this answer, not its content.

> **Where we are**
>
> | What | Ticket | State |
> |---|---|---|
> | New sign-in page | SHOP-412 | ✅ In `main`. |
> | Reset a forgotten password from the sign-in page | SHOP-421 | ✅ Done, tested and pushed. |
> | The reset link works once and expires after 30 minutes | SHOP-422 | ✅ Done, tested and pushed. |
> | An email when the password changes, with an undo link | SHOP-423 | ✅ Done, tested and pushed. |
> | A support user cannot start a reset for a customer | - | ✅ Done, tested and pushed. |
> | Password reset as a whole | SHOP-420 | ⏳ Three of four subtasks done on `feature/420`. |
> | Live check of the reset in the browser | SHOP-424 | 🕓 Waits for the merge request. |
>
> **What I propose next**
>
> | Step | What |
> |---|---|
> | 1 | I open the merge request for SHOP-420. |
> | 2 | We do SHOP-424 together; I give you 3 short scenarios to try. |
> | 3 | After the live check, I adjust the email texts if they read badly. |
>
> Shall I open the merge request?

A repeat call for the same session, after SHOP-424 became ✅, shows only the SHOP-420 row, the
SHOP-424 row and the new row for work that started later. Under the table it adds the line "Done
earlier and already shown: 4 items." The four ✅ rows of the first answer do not appear again.

What makes it work: each What cell says what the product now does, and nothing names a class. Each
State cell starts with its mark, so the eye finds the open rows at once. Each step is one action the
user can approve. The last line asks for a single yes.
