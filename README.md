# DashBoarder

![DashBoarder](docs/screenshots/cover.png)

Turn a tab of Obsidian into a home screen: a grid of 10 x 5 cells where you place small widgets, like the icons and windows of a phone. A widget can be a button that creates or opens a note, a button that runs a script, a search bar, or a window that shows a note with rendered Markdown that you can also edit in place.

I made it because I wanted my vault to open on something I can click. Everything is configured with the mouse, from a panel that appears when you hover an empty cell, and the layout is saved in your vault as a normal note.

On first run the dashboard is empty and shows a hint. Hover any cell, click the **+** and pick a widget type.

![Empty dashboard](docs/screenshots/empty.png)

## Features

- **Grid layout** – 10 columns by 5 rows. Every widget starts as 1 x 1 and can be resized to any size that fits. Drag the corner handle to resize, drag the ✥ handle to move. Widgets never overlap: a move or a resize that would collide with another widget is ignored.
- **Window widget** – a panel that shows a note with rendered Markdown. The 👁 / ✏️ buttons switch between reading and editing the note in place, with automatic saving. Other widgets use the *custom name* of a Window (for example `Window_1`) to decide where to show their file.
- **File opener button** – creates or opens a file of a chosen type: **Note**, **Base**, **Canvas**, **Graph**, **Daily Note** or **Website**.
  - *Note*: creates a new numbered note in a destination folder, optionally from a template, and shows it in the Window you picked.
  - *Base*, *Canvas*, *Graph*: open the normal Obsidian view in a new tab (see the notes below).
  - *Website*: opens a URL in an Obsidian Web viewer tab when that core plugin is enabled, otherwise in your system browser.
- **Code runner button** – creates a new code file (`JSON`, `YAML`, `JS`, `PY`, `HTML` or `CSS`) in a destination folder. Clicking a `.py` or `.js` file runs it with `python` or `node` and shows the output as a notice. The other types are shown in a Window.
- **Search bar** – searches the file names of the vault, with a category filter (All, Notes, Code, Images) and an optional scope folder. A directory panel lets you browse folders and open files, which are shown in a Window.
- **Colors** – six preset colors, your own custom colors, or **Match active Obsidian theme**, which takes the accent color of the theme you are using (Blue Topaz, AnuPpuccin and so on). Each widget has its own color, and the bottom bar follows the dashboard color.
- **Background image** – pick an image from any folder of your vault, with a preview, and remove it whenever you want.
- **Widget actions** – every widget has a small bar with edit, duplicate and delete.
- **Warnings** – a widget gets a red border and a ⚠ badge when something it points to is gone: a deleted Window, a destination folder, a template or a script that cannot be found. Nothing is blocked, it is only a hint.
- **Export and import** – save the whole dashboard as a `.json` file and load it later, or in another vault. Import replaces the current dashboard and asks for confirmation first.
- **Status bar** – shows how many cells and widgets are in use. Drag its top edge to change its height.

![Overview](docs/screenshots/overview.png)

## Usage

1. Click the **layout grid** icon in the ribbon (*Open DashBoarder*). The dashboard opens in a tab.
2. Hover an empty cell and click the **+**. A panel with three columns opens: the widget type on the left, its options in the middle, and the look (name, icon, color) on the right with a live preview. Press **Add Widget**.
3. Edit a widget later with the ✏️ button in its top right corner.
4. Open the **⚙** button in the bottom bar for the dashboard menu:

| Entry | What it does |
| --- | --- |
| Change dashboard bar color | Preset colors, custom colors, or match the active theme |
| Change background image | Choose a vault folder and an image, or remove it |
| Open file in widget window | Pick a Window and a file from the vault to show in it |
| Export / Import configuration | Save the dashboard to JSON or load one |

![Colors](docs/screenshots/colors.png)

### Window and note editing

A Window shows the note it was given. Switch to the pencil to edit the text directly: changes are saved to the file after a short pause and when you click outside.

![Editing a note in a Window](docs/screenshots/note-edit.png)

### Buttons

Give your Windows clear names, because the buttons use those names to choose where to show a file. If there is no Window yet, create one first with **Open New Window**.

![Code runner options](docs/screenshots/code-runner.png)
![Website button options](docs/screenshots/website-button.png)

### Commands

There are no commands and no hotkeys. The ribbon icon opens the dashboard.

### Settings

- **Default template folder** – the folder suggested for templates when you configure a new *Note* button (default: `Templates`).
- **Default color theme for new dashboards** – the preset color a new dashboard starts with.

## Where the data is

- The dashboard (layout, colors, widgets and a log of the last 50 changes) is stored in `Dashboard_Config.md` at the root of your vault. The configuration is JSON inside the note's frontmatter, so you can back it up, sync it or version it like any note.
- The two defaults above are stored in the plugin's own `data.json`.

## Important notes

- **The plugin changes your files.** The Note and Code buttons create files and folders, the Window widget edits the note it shows, and the dashboard rewrites `Dashboard_Config.md`.
- **It runs local programs.** The Code runner starts `python` or `node` on a file from your vault, using Node's `child_process`, only when you click the button. Python and Node must be installed and reachable from your command line. Only run files you trust.
- **Base, Canvas and Graph** cannot be embedded in a custom panel with Obsidian's public API, so those buttons open the normal view in a new tab. The dashboard itself works as a launcher for them.
- **Undocumented parts.** The Web viewer tab is opened with its internal view type (`webviewer`). If it is not available, the plugin falls back to your system browser.
- Desktop only, because it needs Node to run scripts.

## Privacy and disclosures

- No network requests from the plugin, no accounts, no payments, no ads and no telemetry.
- The **Website** button opens the address you typed, in a Web viewer tab or your browser.
- Scripts you run with the Code runner may do anything a script can do, including using the network. That is up to the script, not the plugin.
- Files are read and written only inside your vault.

## Installation

### From the community plugins directory

Open *Settings → Community plugins → Browse*, search for **DashBoarder**, then install and enable it.

### Manual installation

1. Download `main.js`, `manifest.json` and `styles.css` from the latest release.
2. Put them in `<your vault>/.obsidian/plugins/dashboarder/`.
3. Reload Obsidian and enable the plugin in *Settings → Community plugins*.

## Development

The plugin is plain JavaScript with no build step. If you want to modify the plugin for whatever you need, edit `main.js` and `styles.css`, then reload Obsidian.
The current settings of the dashboard are saved in a file called "Dashboard_Config.md", if you uninstall the plugin and reinstall it, or copy that .md file in a different vault and install the plugin there, the new dashboard's settings will sync with that already existing file.

## ⚠️ Disclaimer

This plugin is still under developement, it may have errors and will change over time. 

## License

[MIT](LICENSE) – made by [Panny-Absurdit45](https://github.com/Panny-Absurdit45).
