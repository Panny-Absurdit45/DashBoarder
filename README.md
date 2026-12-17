# DashBoarder

A plugin for Obsidian that turns a tab into a home screen: a 10x5 grid of widgets, each one a small button or window. I made it because I wanted my vault to open on something I can click.

## Widgets

- **Window**: shows a note with rendered Markdown, with a toggle to edit it in place.
- **Open file**: opens a note, base, canvas, graph, daily note or website. Notes open inside a Window widget.
- **Run code**: runs a `.py` or `.js` file, or displays `.json`, `.yaml`, `.html`, `.css` in a Window.
- **Search bar**: searches the vault, with a category filter and a directory panel.
- **Gemini brain**: runs a local Python script (see below) with a prompt history.

Hover any empty cell and press "+" to add a widget. Widgets can be moved, resized, duplicated and deleted. Colors, a background image from a vault folder, and JSON import/export are in the settings.

## Install

Manual, until it is in the community list:

1. Download `main.js`, `manifest.json` and `styles.css` from the latest release.
2. Put them in `<vault>/.obsidian/plugins/dashboarder/`.
3. Enable DashBoarder in Settings, Community plugins.

Desktop only.

## Things to know

- **Files**: the layout is saved in `Dashboard_Config.md` at the vault root, and a few defaults in the plugin's `data.json`.
- **Running code**: the Run code and Gemini brain widgets launch local scripts you choose, using Node's `child_process`. They only run when you press a button.
- **Network**: the plugin makes no network requests itself. The Website widget opens a URL you set in a web viewer or your browser. A script you run may use the network on its own; the example `examples/gemini_brain.py` calls the Gemini API.
- **API key**: if you use the Gemini script, keep the key in your own environment or script, not in a note you sync or share.
- **Limits**: Canvas, Base and Graph can't be embedded in a custom panel with the public API, so those widgets open the normal view.

## License

MIT, see [LICENSE](LICENSE). Made by [Panny](https://github.com/Panny-Absurdit45).
