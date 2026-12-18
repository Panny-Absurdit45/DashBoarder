# DashBoarder

A plugin for Obsidian that turns a tab into a home screen: a 10x5 grid of widgets, each one a small button or window. I made it because I wanted my vault to open on something I can click.

## Widgets

- **Window**: shows a note with rendered Markdown, with a toggle to edit it in place.
- **Open file**: opens a note, base, canvas, graph, daily note or website. Notes open inside a Window widget.
- **Run code**: runs a `.py` or `.js` file, or displays `.json`, `.yaml`, `.html`, `.css` in a Window.
- **Search bar**: searches the vault, with a category filter and a directory panel.

Hover any empty cell and press "+" to add a widget. Widgets can be moved, resized, duplicated and deleted. Colors, a background image from a vault folder, and JSON import/export are in the settings.

## Install

Manual, until it is in the community list:

1. Download `main.js`, `manifest.json` and `styles.css` from the latest release.
2. Put them in `<vault>/.obsidian/plugins/dashboarder/`.
3. Enable DashBoarder in Settings, Community plugins.

Desktop only.

## Things to know

- **Files**: the layout is saved in `Dashboard_Config.md` at the vault root, and a few defaults in the plugin's `data.json`.
- **Running code**: the Run code widget launches a local `.py` or `.js` file you choose, using Node's `child_process`. It only runs when you press the button.
- **Network**: the plugin makes no network requests itself. The Website widget opens a URL you set in a web viewer or your browser. A script you run may use the network on its own.
- **Limits**: Canvas, Base and Graph can't be embedded in a custom panel with the public API, so those widgets open the normal view.

## License

MIT, see [LICENSE](LICENSE). Made by [Panny](https://github.com/Panny-Absurdit45).
