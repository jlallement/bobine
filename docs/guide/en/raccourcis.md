# Keyboard shortcuts

Bobine’s shortcuts, menu by menu. Menu shortcuts work anywhere in the window, even when the
keyboard is in the terminal or in a page of the built-in browser.

The same list is in the app: Help › Keyboard Shortcuts (⌘/), or Settings › Keyboard shortcuts.

<a id="menus"></a>

## Menu shortcuts

<!-- raccourcis:menus -->
| Shortcut | Command | Menu |
|---|---|---|
| ⌘, | Settings… | Bobine |
| ⌘N | New Conversation | File |
| ⌘K | Search Conversations | File |
| ⇧⌘O | Resume a Session… | File |
| ⌥⌘B | Quick Entry | File |
| ⌘W | Close Window | File |
| ⌘F | Find… | Edit |
| ⌘G | Find Next | Edit |
| ⇧⌘G | Find Previous | Edit |
| ⌘1 | Code space | View |
| ⌘2 | Chat space | View |
| ⌘B | Sidebar | View |
| ⌘J | Side Panel | View |
| ⇧⌘J | Maximize Panel | View |
| ⌃` | Terminal | View |
| ⇧⌘D | Changes | View |
| ⌘P | Filter files | View |
| ⇧⌘Y | Show tree | View |
| ⌘0 | Actual Size | View |
| ⌘+ | Zoom In | View |
| ⌘− | Zoom Out | View |
| ⌃⌘F | Enter Full Screen | View |
| ⌘L | Focus Message Box | Conversation |
| ⌘. | Stop Response | Conversation |
| ⇧⌘A | Aside… | Conversation |
| ⌥⌘↑ | Previous Conversation | Conversation |
| ⌥⌘↓ | Next Conversation | Conversation |
| ⇧⌘U | My activity | Window |
| ⌘? | Bobine Help | Help |
| ⌘/ | Keyboard Shortcuts | Help |
<!-- /raccourcis:menus -->

<!-- si: finder -->
The Edit and Window menus also have the usual macOS shortcuts (⌘Z, ⌘C, ⌘V, ⌘A, ⌘M…).
<!-- si: !finder
The ☰ menu (or Alt) also has the usual editing shortcuts (⌘Z, ⌘C, ⌘V, ⌘A…).
-->
Help › Diagnostics… and Help › Show Log have no shortcut.

<a id="fenetre-rapide"></a>

## Quick Entry

⌥⌘B opens Quick Entry from any app, even when Bobine isn’t in front. To change this shortcut:
Settings › General › Quick Entry, choosing ⌥⌘B, ⌥Space, ⇧⌥Space or Off. If another app has
already taken the shortcut, Bobine says so below the setting; Quick Entry stays in the File menu.

<a id="saisie"></a>

## In the message box

<!-- raccourcis:saisie -->
| Key | What it does |
|---|---|
| ↩ | Send the message |
| ⇧↩ | New line |
| ⇧⇥ | Switch mode (agent, plan…) |
| Esc | Stop the response, close a menu |
| / | Commands (at the start of a message) |
| @ | Attach a file from the folder |
| ↑ | In an empty box, bring back the last queued message |
| 1–9 | Choose an answer in a question |
| ↑ ↓ | Git view: browse the files |
| Space | Git view: check the file |
| → ← | Git view: expand or collapse the diff |
| ⌘A | Git view: check the files shown |
| ⌘↩ | Git view: commit the checked files |
<!-- /raccourcis:saisie -->

In the Git view, ⇧Space on a file checks (or unchecks) all the shown files with the same status; on
a file in conflict, ↩ opens it in your editor.

In the `/` and `@` menus: ↑ and ↓ move between lines, ↩ or ⇥ choose (⇥ completes a command
without sending it), Esc closes the menu.

<a id="dialogues"></a>

## In dialogs and comments

⌘↩ confirms without leaving the keyboard: “Run in parallel…”, “Request review…”, a comment on a
diff line, a comment on an annotated page. Esc closes the dialog.

In Settings, ⌘F goes to the search field.

<a id="fichiers"></a>

## In the Files tab

In the filter:

| Shortcut | What it does |
|---|---|
| ↑ and ↓ | Previous result, next result |
| ↩ | Open the file (at the line, with `path:42`) |
| ⌘↩ | Open it in your editor |
| ⇧↩ | Mention it in the message box |
| Esc | Clear the filter; if it is empty, go back to the message box |

In an open file:

| Shortcut | What it does |
|---|---|
| ⌘F | Find in the file (↩ next match, ⇧↩ previous, Esc close) |
| ⌃G | Go to a line |

See also: [Panels](panneaux.md#fichiers).

<a id="navigateur"></a>

## In the built-in browser

When the page is focused:

| Shortcut | What it does |
|---|---|
| ⌘+, ⌘−, ⌘0 | Zoom the page in, out, back to 100% |
| ⌘L | Go to the address bar |
| ⌘R | Reload the page |
| ⌘[ and ⌘] | Previous page, next page |
| Esc | Exit annotation mode |

When the page isn’t focused, ⌘+, ⌘− and ⌘0 zoom all of Bobine’s interface.

See also: [Panels](panneaux.md#navigateur).
