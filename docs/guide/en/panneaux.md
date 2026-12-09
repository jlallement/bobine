# Panels

The side panel shows what the agent is doing, and lets you take over: the session, changes, files,
the built-in browser, the terminal, the iOS Simulator, the Android Emulator, the to-do list.

Here you can:

- [open, close and maximize the panel](#panneau);
- read the [Session tab](#session);
- review and comment on [changes](#modifications);
- browse the project’s [files](#fichiers);
- use the [built-in browser](#navigateur), and [annotate a page](#annoter);
- use the [terminal](#terminal);
- see the [iOS Simulator](#simulateur-ios) and the [Android Emulator](#android);
- follow the [to-do list](#taches) and the [ACP messages](#echanges-acp).

<a id="panneau"></a>

## Open, close and maximize the panel

- ⌘J opens or closes the panel (View › Side Panel). It opens on its own on the Session tab when
  the window has room.
- Tabs only appear for the tools used in the conversation; the others are in the **+** menu
  (“Open a tool”). A new tab is added on the right.
- ✕ (or a middle click) closes a tab without stopping the tool; it comes back when the agent uses
  it again.
- **Maximize Panel** (⇧⌘J, or double-click its edge) gives it the conversation’s space. Its
  header then tells you whether the agent is responding or waiting for your answer; a click takes
  you back to the conversation.
- Drag its edge to change its width.

<a id="session"></a>

## The Session tab

The conversation at a glance:

- **Environment**: agent, model and mode (one click to change), folder,
  [other folders](plusieurs-dossiers.md), branch or worktree;
- **Context**: how much of the agent’s context is used, by category (Messages, Bobine tools,
  Other MCP servers, Agent, Free). It’s an estimate, at no cost;
- **Changes**: what the conversation changed (**Conversation** line) and the folder’s uncommitted
  files (**Folder** line); a click opens the Changes tab;
- **Running**: terminals, dev servers, subagents, delegated tasks, with how long they’ve been
  running and a button to stop them.

<a id="modifications"></a>

## Changes

The **Changes** tab (⇧⌘D) has two or three views:

- **Conversation**: what the agent changed with its editing tools, file by file, with their diff.
  At the top, **Whole conversation | This turn**: “This turn” only shows what the last turn changed
  (the same count as the turn footer in the conversation), and says when commands may have written
  something else, with **See the Git view**. Each change can be reverted file by file; under “This
  turn”, the file goes back to how it was before this turn, and earlier turns’ work stays.
- **Git**: the repository status, to [commit](worktrees.md#committer) and, in a worktree,
  [ask the agent to merge](worktrees.md#fusionner); pushing or opening a PR goes through the agent
  or a terminal;
- **Tasks**, in the source conversation of tasks: see
  [Delegated tasks](conversations-filles.md#suivre).

**Comments on the diff.** Hover over a line of the diff and click **+** to add a comment
(⇧-click for a range of lines; ⌘↩ to add it). **Send to the agent** sends them all in one message
that quotes the file, the lines and the code. They’re kept until you send them.

The **Request review…** icon in the view bar starts a review by another agent: see
[Request review](faire-relire.md).

A link to a file in a response (`path:line`) opens it in the [Files](#fichiers) tab, at that
line; ⌘-click opens it in your editor (VS Code, Cursor, Zed, JetBrains IDEs), chosen in
Settings › General.

<a id="fichiers"></a>

## Files

The **Files** tab opens on demand: **+** menu, ⌘P (the cursor goes to the filter) or ⇧⌘Y (**Show
tree**). It shows the tree of the conversation’s folder and of its
[other folders](plusieurs-dossiers.md). Hidden files are there; files ignored by git too, dimmed. The
`.worktrees` folder of [delegated tasks](worktrees.md) is not, nor in the ⌘P search.

- **Filter**: by name or path; `path:42` goes to line 42.
- A file opens **Read-only**, highlighted and numbered: Markdown rendered (or **Source**), images.
  ⌘F searches in it, ⌃G goes to a line.
- **Comment on a line**: the speech-bubble icon, when hovering the line number (⇧-click for a
  range); it is sent with the comments on the [changes](#modifications), through **Send to the
  agent**.
- A file’s menu opens it in your editor or in the default app, shows it in its folder, mentions it
  in the message box (you can also drag its row onto the message box), copies its path or shows
  its diff.
- Maximized (⇧⌘J), the file and the tree sit side by side.

On a delegated task’s row (Changes › Tasks), **Browse files** opens the tab on its worktree.

<a id="navigateur"></a>

## The built-in browser

Pages the agent opens show up in the **Browser** tab; you can also type an address
(`localhost:3000`…). The agent can read the page, click, fill in fields and take a screenshot.
Before opening a site, it asks for your approval (see
[Permissions](conversations.md#autorisations)).

<!-- si: finder -->
- **Links.** In the conversation, a link to an address on your Mac (`http://localhost:3000`…)
  opens in the built-in browser; ⌥-click opens it in your Mac’s browser. Other links open in your
  Mac’s browser.
<!-- si: !finder
- **Links.** In the conversation, a link to an address on your computer
  (`http://localhost:3000`…) opens in the built-in browser; ⌥-click opens it in your browser.
  Other links open in your browser.
-->
- **Zoom.** With the page focused: ⌘+, ⌘− and ⌘0. A “110%” chip in the address bar resets the
  page to 100% in one click. Other shortcuts: [Keyboard shortcuts](raccourcis.md#navigateur).
- **Screen size and theme.** The **Device** button in the address bar opens a bar: pick a device
  (iPhone SE, iPhone 14, iPad mini, Laptop…, with its size), a custom width × height (200 to
  4,000 px; pasting “390x844” fills both fields; ↑ / ↓ by 1, ⇧ by 10; Esc cancels), rotate the
  screen, and force the page theme (Auto, Light, Dark). A page larger than the panel is scaled
  down to fit (the scale is shown). The setting applies to every tab of the conversation until
  Bobine quits; closing the bar gives back the panel width and the Auto theme. Only the screen
  size is imitated, as a touch screen: it is not the real device (same browser, same pixel
  density), and a page that checks for touch while loading only sees it once reloaded.
- **When the agent tries a size.** During its turn, the agent can try another size or theme: a
  chip in the address bar says so (“375 × 812 · dark”), the bar shows its values greyed out, and
  **Take over** (or a click on the chip) gives your setting back at once. Otherwise it comes back
  by itself at the end of the agent’s turn.
- **Attach this page to the message**: this toolbar icon attaches a screenshot of the page to
  your next message.
- **Downloads.** Each file asks “Save As”, even when the agent is the one clicking: nothing is
  saved without your approval.
- **Dev servers.** The ones the agent starts get their own bar in the tab, with their log and
  **Stop server**.
- **Self-signed certificate** (HTTPS dev server: Vite, Webpack…). The tab shows a warning instead
  of the page. For a local or private address (`localhost`, `192.168.…`, a `*.local` or `*.test`
  that leads to your network…), **Advanced** then **Continue to … (not secure)** opens it, for
  that exact certificate, until Bobine quits; tick **Remember this certificate** to keep it. “Not
  secure” then shows in the address bar; clicking it offers **Stop accepting**. A new certificate
  asks again; a public site, or a revoked certificate, doesn’t offer to continue (**Open in
  browser**). The agent can never accept one, and a window opened by a page accepts no exception.
  You can also revoke it in Settings › Privacy.
- **Sign-ins.** Cookies and sign-ins in the built-in browser are kept from one launch to the
  next; see [Settings](reglages.md#navigateur).

<a id="annoter"></a>

### Annotate a page

1. Click the **Annotate the page** icon (a speech bubble with a +) in the toolbar.
2. Click where you want to leave a comment, write it, then **Add** (or ⌘↩). The page scrolls and
   zooms as usual; you can annotate several screens.
3. **Send to the agent**: the comments go in one message, with a screenshot of each annotated
   screen and the elements they point to.

Esc exits annotation mode; comments are kept until you send them.

<a id="terminal"></a>

## The terminal

The **Terminal** tab (⌃`) is a real terminal, in the conversation’s folder. **+** opens a new
terminal.

- The agent runs its commands there in its own tabs, without a pager (`git log` doesn’t hang),
  and never touches yours. It asks for your approval before running a command.
- Select some text, then **Add to message** to attach it to your message.
- The `@terminal` mention attaches the last lines of the terminal.
- **Open a terminal here**, in the folder menu below the message box, opens this terminal in the
  conversation’s folder.

The terminal font is set in Settings › Appearance.

<a id="simulateur-ios"></a>

## The iOS Simulator

The **iOS** tab shows the simulator live: the agent can boot it, install and run the app, tap the
screen, take screenshots and record a gesture. You can also tap and scroll the app yourself.

You need the full Xcode 27 (not just the command line tools), an iOS runtime and a simulator
(Xcode › Window › Devices and Simulators). Touch input, screen reading and video go through the
simulator engine, which comes with Bobine. Without Xcode 27, the tab says so and what to do.
Settings › Diagnostics checks all of this.

- At the top: **Zoom out**, **Fit to panel** (the default), **Actual size** (1:1), **Zoom in**.
  When zoomed in, the scroll wheel moves the view.
- Below the device: **Home**, **Lock** and **Attach this screen to the message**.

Before building, the agent asks for your approval (**Build**, **Always this command here** or
**Deny**).

<a id="android"></a>

## The Android Emulator

The **Android** tab does the same with the Android Emulator (you need the Android SDK): live
device, gestures, Back, Home and Recent apps buttons, and **Attach this screen to the message**.

<a id="demarrer-appareil"></a>

### Start a device from the panel

When no device is running, the **iOS** or **Android** tab lists your simulators or virtual devices
with **Start**, without going through the agent. The boot shows its elapsed time and **Stop**; the
screen comes up on its own once the device is ready. If it didn’t start, the tab says why (with
**Details**) and offers **Try again**; if it takes too long, **Keep waiting**. If Xcode, the
Android SDK or a virtual device is missing, the tab says what to do: Bobine installs nothing.

While a device runs, click its name: pick another running device, **Start another device** or
**Stop**. The agent is told when you switch or stop devices. A started device stays running when
you close the tab or Bobine. A device started from Xcode or Android Studio shows while it starts,
and Bobine never stops it.

<a id="taches"></a>

## The to-do list

When the agent keeps a to-do list, the **To-dos** tab shows it, with “done / total” in its name.
While the agent works, the list also sits just above the message box; a click collapses it to one
line.

<a id="echanges-acp"></a>

## ACP messages

To understand what the agent is doing: **+** menu › **ACP messages**. The messages exchanged
between Bobine and the agent show up live, in both directions; a click expands the raw JSON.
Filter, pause, and copy as NDJSON. Keys and tokens are masked; only the conversation’s last 2,000
messages are kept, in memory only.
