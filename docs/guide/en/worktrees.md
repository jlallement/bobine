# Worktrees

A git worktree is a second working folder for the same repository, on its own branch. A
conversation in a worktree works on its own: the agent changes whatever it wants there without
touching your folder, and you can run several in parallel. Bobine creates the worktree, shows its
changes and commits what you check; to bring the work back into `main`, it asks the agent.

Here, you can:

- [open a conversation in a worktree](#nouveau-worktree);
- [set up each new worktree](#preparation): copy `.env`, run `pnpm install`;
- [commit](#committer), then [ask the agent to merge](#fusionner);
- [delete a conversation along with its worktree](#supprimer);
- find [orphan worktrees](#orphelins);
- know [what Bobine does with git, and what it leaves to the agent or the terminal](#git-garanties).

<a id="nouveau-worktree"></a>

## Open a conversation in a worktree

1. Below the message box, click the folder (**Working folder** menu).
2. Choose **New conversation in a worktree**.

Bobine opens a new conversation, with the same agent and the same folder, in a fresh worktree:

- the branch is named `bobine/<date>-<time>-<code>`;
- the folder is `.worktrees/<name>` at the root of the repository (Bobine adds it to
  `.git/info/exclude`, without touching your tracked files);
- the worktree starts from the current commit of the original folder.

The menu item only appears in a git repository with at least one commit.

**The starting card.** At the top of the conversation, a card shows which branch and commit the
worktree starts from. If the original folder has uncommitted changes, it warns you: they are not in
the worktree. **Git view** opens the Changes tab.

In the conversation, the folder below the message box shows the worktree’s branch.

**Side by side.** To follow two conversations at once: in a conversation’s menu in the sidebar,
**Open side by side**.

<a id="preparation"></a>

## Set up each new worktree

A fresh worktree only contains the files tracked by git: no `.env`, no `node_modules`. Two files at
the root of the repository make it ready to use. They apply to every conversation in a worktree,
including [delegated tasks](conversations-filles.md) and
[scheduled tasks](taches-planifiees.md).

<a id="worktreeinclude"></a>

### Copy ignored files: `.worktreeinclude`

List in `.worktreeinclude`, using `.gitignore` syntax, the git-ignored files to copy over from the
original folder:

```gitignore
.env
.env.local
config/secrets.json
```

Only files that git actually ignores are copied. Never symbolic links, anything outside the
repository, or a file already in the worktree. At most 5,000 files and 500 MB.

Keep this file for small configuration files: for dependencies, a pattern like `node_modules/`
quickly hits the limit. Install them with the `setup` command instead.

<a id="worktree-json"></a>

### Run commands: `.bobine/worktree.json`

```json
{
  "setup": "pnpm install",
  "archive": "docker compose down"
}
```

- `setup` runs when the worktree is created, after the copy, at the root of the worktree. It has
  15 minutes at most.
- `archive` runs in the worktree just before Bobine deletes it, along with its conversation. It has
  2 minutes at most; a failure doesn’t prevent the deletion.

Both are optional. Each is **one** shell command, written as a single string (to chain several:
`pnpm install && pnpm build`). A list, any other key or invalid JSON is ignored without a message.

The commands receive these variables: `BOBINE_WORKTREE_SOURCE` (the original folder),
`BOBINE_WORKTREE_PATH` (the worktree) and `BOBINE_WORKTREE_BRANCH` (its branch).

Bobine reads these two files in the original folder, uncommitted changes included.

<a id="accord"></a>

### Give your approval

The commands come from the repository: Bobine never runs them without your approval. The
**Worktree setup** card in the conversation shows them, **On creation** and **On removal**:

- **Allow and run**: the `setup` command runs, with its status and output in the card. The
  approval applies to this repository and to these exact commands.
- **Continue without setup**: nothing is run in this worktree; the agent knows the setup didn’t
  happen.

Bobine asks again if a command changes, even between the card appearing and your click: in that
case, nothing is run and the card shows the new commands.

![The “Worktree setup” card: the copied file, the two commands and the approval to give](../images/en/worktrees-preparation.png)

A message sent before the approval waits: the card says so, and it is sent when the command ends.
While the command runs:

- **Stop** stops the command; queued messages are sent;
- **Continue without waiting** (when a message is waiting) lets the command finish and sends the
  message right away.

If the command fails, the conversation goes on and the agent knows; the output is expanded in the
card. The list of copied files can be expanded too.

**Without you.** A delegated task or a scheduled task doesn’t wait for approval: it goes ahead
without the setup, and says so. A command that is already allowed runs as usual.

**Withdraw an approval**: Settings › Privacy › **Allowed without asking**, line
“Worktree setup · …”, **Revoke**. See [Settings](reglages.md#autorisations).

<a id="vue-git"></a>

## A worktree’s Git view

Open the **Changes** tab of the side panel (⇧⌘D), then the **Git** view. At the top: the branch,
its starting point, and its state (“2 commits on the branch”, “3 files to commit”, “Merged into
main.”…). Below: the changed files (nothing is checked for you) and three actions: **Commit**,
**Ask the agent to merge** and **Open the terminal**.

<a id="committer"></a>

## Commit

The Git view checks nothing for you. The **Arrange** menu sorts files by **Status**
(**Conflicts**, **Modified**, **Renamed**, **New**, **Deleted**, each group with its checkbox) or
by **Folder**; clicking a file’s row opens its diff.

1. Check the files to commit. **Check all**, a group’s checkbox and ⌘A only check what is shown. A
   file that appeared while you were reviewing has a small dot (“new” on hover) and is never
   checked for you.
2. At the bottom, the desk suggests the message: a subject in English based on the checked files,
   in the format set in Settings › General › **Commit message** (Conventional Commits on, gitmoji
   off, with a preview). **✦ Draft** asks the agent for the message, which it writes into the
   field, with **Stop**: only when you click, in a separate session that costs. Turning off the
   **Written by the agent** setting removes this button.
3. **Commit** (or ⌘↩).

A file in conflict has no checkbox and is never checked: open it in your editor from its row
(Enter on the keyboard).

“secret?” flags a file that looks like a secret (`.env.local`…): once checked, a warning shows
above the button, without blocking. While an agent is working in the folder, **Commit** is greyed
out, with the reason. Beyond 500 files, the view shows the first 500: commit the rest from a
terminal.

A file still in conflict in the repository (unmerged) refuses the commit: resolve the conflict in
your editor, or ask the agent to, then refresh the view. Conflict markers (`<<<<<<<`, `=======`,
`>>>>>>>`) in a checked file mark it “markers?”, and **Commit** then asks for **Commit anyway**.
The same rule applies to **Commit** in a worktree’s bar.

To undo a commit, ask the agent, or do it in a terminal.

“Commit” is also available outside worktrees, in the Git view of an ordinary conversation.

<a id="fusionner"></a>

## Merge, push, open a PR: through the agent or the terminal

Bobine merges nothing, pushes nothing and opens no pull request. These go through the agent, which
does them in the conversation with all its context, or through your terminal.

**Ask the agent to merge.** This button, in a worktree’s Git view and on the card of
[delegated tasks](conversations-filles.md), sends instructions to the agent of the source
conversation (to the conversation’s own agent if it has none): merge the `bobine/…` branch into the
base branch, resolve the conflicts, then say what it did. The button becomes “Instructions sent to
the agent”; what follows is in that agent’s thread.

The button is greyed out, and says why on hover or keyboard focus, when:

- the worktree has uncommitted changes: commit first;
- there is nothing to merge: the base already has everything;
- an agent is still working in the worktree: wait for its turn to end;
- the base branch can’t be found, or the worktree is on no branch.

If the agent switched branches or renamed the branch, a warning above the actions says so: tell
it which one to merge.

**Push, open a PR, resolve a conflict, undo a commit.** Ask the agent in the conversation (“push
the branch and open a PR”), or do it yourself: **Open the terminal** opens the system terminal in
the worktree, and a file opens in your editor from the Git view.

<a id="supprimer"></a>

## Delete a conversation along with its worktree

A conversation that has a worktree is deleted like any other: it goes to the trash. The **Also
delete the worktree and the branch** checkbox is checked by default only when nothing would be
lost; otherwise, Bobine says what would be (uncommitted files, commits kept nowhere else, items
ignored by git).

When it is checked, Bobine runs the `archive` command if you allowed it, then deletes the worktree
and its local branch the way git does without forcing:

- a worktree that has changes, or is locked (`git worktree lock`), is kept;
- a branch whose commits are not merged is kept.

What is kept is said (“its worktree is kept: …”) and joins the list of
[orphan worktrees](#orphelins). Nothing is deleted on a remote repository.

A worktree where nothing was done disappears on its own when Bobine quits.

<a id="orphelins"></a>

## Orphan worktrees

A worktree used by no conversation, trash included, stays on disk: for example when git refused to
delete it. Settings › Data › **Orphan worktrees** lists them, read-only; **Search** reads the list
again. Each line offers **Open the terminal** in the worktree, or says “folder missing” if its
folder no longer exists.

Bobine removes none of them: do it with git in the terminal (`git worktree remove`,
`git branch -d`), or ask an agent.

<a id="git-garanties"></a>

## Git in Bobine: what it does, what it leaves

**What Bobine does**, only when you ask: create a conversation’s worktree, commit the checked
files, and delete a worktree along with its conversation, without forcing. **Ask the agent to
merge** writes nothing to the repository: the agent does the merge.

**What it doesn’t do**: merge, resolve a conflict, undo a commit, set changes aside (`git stash`),
push, open a PR or an MR, follow CI. Ask the agent, or do it in your terminal or your editor.
Before running a `git` command, Bobine checks it against the list of what it actually runs:
anything else (`push`, `fetch`, `stash`, `merge`, `gh`, `glab`…) is refused without running
anything, even written another way (abbreviated or grouped option, alias). So Bobine never sends
anything to a remote repository.

**On your disk**, nothing is deleted without being shown first, then counted again at the moment
of deleting: uncommitted changes, commits kept nowhere else (detached HEAD, submodules), items
ignored by git. If anything changed in between, nothing is deleted and you are told.

**What this barrier doesn’t guard**:

- the commands the **agent** runs itself, in its terminal, including the merges and pushes you ask
  it for: it can write `git push --force`. With IBM Bob, deny it
  [everywhere](conversations.md#regles-bob); with OpenCode, set `permission` so that it asks
  ([Agents](agents.md#autorisations));
- the [worktree setup](#accord) commands, which you approve;
- what you run in your terminal.
