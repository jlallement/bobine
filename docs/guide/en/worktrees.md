# Worktrees

A git worktree is a second working folder for the same repository, on its own branch. A
conversation in a worktree works on its own: the agent changes whatever it wants there without
touching your folder, and you can run several in parallel. When the work is ready, Bobine brings it
back into `main` without a terminal.

Here, you can:

- [open a conversation in a worktree](#nouveau-worktree);
- [set up each new worktree](#preparation): copy `.env`, run `pnpm install`;
- [commit](#committer), [push outside a worktree](#pousser), [open a PR](#pr),
  [merge into `main`](#fusionner);
- [clean up](#nettoyer) the worktree once merged;
- find [orphan worktrees](#orphelins);
- know [what Bobine does with git, and what it will never do](#git-garanties).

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
- `archive` runs in the worktree just before Bobine deletes it (“Clean up”, or deleting the
  conversation along with its worktree). It has 2 minutes at most; a failure doesn’t prevent the
  deletion.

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
main.”…). Below: the changed files (nothing is checked for you) and the actions.

<a id="committer"></a>

## Commit

The Git view checks nothing for you. Files are grouped by status (**Modified**, **New**,
**Deleted**) or by **Folder**; clicking the name or the chevron expands the diff.

1. Check the files to commit. **Check all**, “check all N” and ⌘A only check what is shown. A file
   that appeared while you were reviewing is marked “appeared since” and is never checked for you.
2. At the bottom, the desk suggests the message: a subject in English based on the checked files,
   in the format set in Settings › General › **Commit message** (Conventional Commits on, gitmoji
   off, with a preview). With **Written by the agent**, the agent’s suggestion replaces it as long
   as you haven’t touched it.
3. **Commit N files** (or ⌘↩).

“secret?” flags a file that looks like a secret (`.env.local`…): once checked, a warning shows
above the button, without blocking. While an agent is working in the folder, **Commit** is greyed
out, with the reason. Beyond 500 files, the view shows the first 500: commit the rest from a
terminal.

A file still in conflict in the repository refuses the commit. Conflict markers (`<<<<<<<`,
`=======`, `>>>>>>>`) in a checked file mark it “markers?”, and **Commit** then asks for **Commit
anyway**. The same rule applies to **Commit** in a worktree’s bar and to **Commit first**.

**Undo** cancels the latest commit; its changes are back to be committed. It refuses a commit
already on a remote branch, and a merge commit.

“Commit” is also available outside worktrees, in the Git view of an ordinary conversation.

<a id="pousser"></a>

## Push and publish, outside a worktree

In the Git view of an ordinary conversation, when nothing is checked, the desk offers:

- **Push**, when the branch tracks its remote branch and has commits to push;
- **Publish to <remote>**, when the branch isn’t tracked anywhere and the repository has a single
  remote (**Track <remote>/<branch> and push** if that branch already exists there). For `main`,
  `master` or `develop`, you’re asked to confirm.

Bobine only sends the branch: never a force push, never a fetch or pull, never a skipped hook.
After pushing, **Undo** is no longer possible. While an agent is working in the folder, **Push** is
greyed out.

In other cases (several remotes, a branch that tracks another branch or a separately configured
repository), there’s no button: the `git push` command is offered to copy. A refusal from the
server (remote commits you don’t have, protected branch, `pre-push` hook) is said in one sentence,
with git’s full output and **Open in <editor>** (the terminal, without an editor); if commits are
missing, get them (`git pull`, to copy), resolve any conflicts, then push again.

In a worktree, the branch is pushed with its PR: see [Open a pull request](#pr). What Bobine never
does on a remote repository: [Git in Bobine](#git-garanties).

<a id="pr"></a>

## Open a pull request

1. Click **Open a PR**.
2. Review the suggested **Title** and **Description**.
3. Click **Push and open the PR**.

Bobine pushes the branch, then creates the PR with the `gh` command. You need
[`gh` installed and signed in to GitHub](depannage.md#gh) and a remote repository; otherwise, the
reason appears below the buttons. After that, the Git view follows the PR and its CI: see
[PR and CI tracking](suivi-pr-ci.md).

<a id="fusionner"></a>

## Merge into `main`

Click **Merge into main** (or the name of your base branch). The button is greyed out while the
worktree still has uncommitted changes, or when there is nothing to merge; hovering it, or
focusing it with the keyboard, says why.

Bobine first updates the worktree with the base if the base has moved on, then moves the base
forward.

**Conflicts.** If the update runs into conflicts, the view lists them file by file:

- **Let the agent resolve**: the agent removes the conflict markers; its resolution is committed
  on the branch, and nothing goes into the base without you. The view says so (“Conflict resolved
  by the agent…”): review the resolution (**Conversation** tab, **Request review…**), then **Merge
  into main**. In a worktree conversation that is not another one’s task, this note does not come
  back after Bobine restarts, but nothing is merged without that button;
- **Retry**, after resolving them yourself;
- **Abort**: the branch goes back to how it was.

**The main folder has uncommitted changes.** The merge could overwrite them: Bobine refuses to go
ahead and lists the files. Two choices:

- **Commit first**: a message is suggested, then **Commit, then merge**;
- **Set aside**: only what blocks the merge is put away (`git stash`) during the merge, then
  restored; untracked files the merge doesn’t write stay in place. If the changes can’t come back
  without a conflict, the folder stays as the merge left it, they stay intact in `git stash`, and
  the card gives the command that takes them back (`git stash apply <hash>`).

While a turn is in progress in the main folder (an agent responding or waiting for your
approval), **Commit, then merge** is refused before anything is committed, with the reason: try
again once the turn has ended.

<a id="nettoyer"></a>

## Clean up

Once the branch is merged (or its PR merged on GitHub), **Clean up** archives the conversation,
runs the `archive` command if you allowed it, then deletes the worktree and its local branch. The
remote branch stays (GitHub can delete it itself, depending on the repository’s setting). Brought
back from the archive, the conversation continues in the main folder. If uncommitted files
remain, the question says so (“1 uncommitted file would be lost”) and **Keep** is the default
button. Cleaning up an open delegated task takes you back to its source conversation.

**Deleting a conversation that has a worktree**: the **Also delete the worktree and the branch**
checkbox is checked by default only when nothing would be lost; otherwise, Bobine says what would
be.

A worktree where nothing was done disappears on its own when Bobine quits.

<a id="orphelins"></a>

## Orphan worktrees

A worktree whose conversation was deleted stays on disk. To find them: Settings › Data
› **Orphan worktrees**. **Clean up** deletes the worktree and the branch Bobine
created (never one of yours), after confirmation (Bobine says whether there are uncommitted files or
unmerged commits left). The `archive` command isn’t run in this case.

A big worktree is set aside, then erased in the background. If the app is quit while erasing, it
resumes at the next launch; what remains shows in the same list, with **Resume**. A locked
worktree (`git worktree lock`) left set aside has its line there, with nothing erased: **Put it
back**, or **Open folder** if its place is taken.

<a id="git-garanties"></a>

## Git in Bobine: what it does and will never do

**What Bobine does**, only when you click: commit the checked files, undo the latest commit, merge
a working branch, and push **one** branch:

- **Push** and **Publish**: your branch, to the remote branch of the same name;
- **Open a PR**: the branch Bobine created for the worktree.

Every push names its destination (`refs/heads/<branch>:refs/heads/<branch>`), without `+`, and
sends neither tags nor the repository’s push options (on GitLab: automatic merge, branch
deletion). A repository setting that would redirect it (`remote.<remote>.push`, `pushurl`,
`pushInsteadOf`) or run a program (`receivepack`, `vcs`) is refused and named.

**What Bobine will never do on a remote repository**: delete a branch, force a push (`--force`,
`--force-with-lease`, a `+` refspec), mirror or prune (`--mirror`, `--prune`), merge a PR while
deleting its branch. Before running a `git`, `gh` or `glab` command, Bobine checks it against the
list of what it actually runs: anything else is refused without running anything, even written
another way (abbreviated or grouped option, alias). **Clean up** leaves the remote branch in place.
Locally, `git stash` is only used in the app’s own forms: never `clear` or `pop`, and it only
drops the entry it has just restored.

**On your disk**, nothing is deleted without being shown first, then counted again at the moment
of deleting: uncommitted changes, commits kept nowhere else (detached HEAD, submodules, merged
PR), items ignored by git. If anything changed in between, nothing is deleted and you are told.

**What this barrier doesn’t guard**:

- the commands the **agent** runs itself, in its terminal: it can write `git push --force`. With
  IBM Bob, deny it [everywhere](conversations.md#regles-bob); with OpenCode, set `permission` so
  that it asks ([Agents](agents.md#autorisations));
- the [worktree setup](#accord) commands, which you approve;
- what the server does on its own: a GitHub repository set to delete the branch on merge deletes
  it when Bobine merges the PR. The PR card says so beforehand.

**Push yourself.** When Bobine offers no button, or the push is refused, push from your terminal
or your editor (**Open in <editor>**): the `git push` command offered to copy; if remote commits
are missing, `git pull`, then `git push`. Bobine never forces for you: forcing stays your
decision, in your terminal.
