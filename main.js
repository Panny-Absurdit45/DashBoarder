const obsidian = require('obsidian');
const child_process = require('child_process');
const path = require('path');

const VIEW_TYPE_DASHBOARD = 'dashboarder-shell-view';

// ==========================================================================
// PALETTE TEMI
// ==========================================================================
const THEME_COLORS = {
    blue:    { primary: '#008AFF', secondary: '#81C5FF' },
    magenta: { primary: '#FF0067', secondary: '#FFB3B3' },
    green:   { primary: '#65FF00', secondary: '#B8FF8A' },
    yellow:  { primary: '#FFBD00', secondary: '#FFD900' },
    purple:  { primary: '#A200FF', secondary: '#D284FF' },
    grey:    { primary: '#9F9F9F', secondary: '#BDBDBD' }
};
const THEME_ORDER = ['blue', 'magenta', 'green', 'yellow', 'purple', 'grey'];

const WIDGET_TYPES = [
    { id: 'new-window', label: 'Open New Window', icon: '🪟' },
    { id: 'open-file', label: 'Configure File Opener Button', icon: '📄' },
    { id: 'run-code', label: 'Configure Code Runner Button', icon: '⚙️' },
    { id: 'search-bar', label: 'Open Search Bar', icon: '🔍' },
    { id: 'gemini-brain', label: 'Configure Second Brain Gemini Widget', icon: '✨' }
];

const FILE_TYPE_OPTIONS = [
    { id: 'note', label: 'Note' },
    { id: 'base', label: 'Base' },
    { id: 'canvas', label: 'Canvas' },
    { id: 'graph', label: 'Graph' },
    { id: 'daily', label: 'Daily Note' },
    { id: 'web', label: 'Website' }
];
const FILE_TYPE_ICONS = { note: '📄', base: '🧱', canvas: '🖌️', graph: '🕸️', daily: '📅', web: '🌐' };
const FILE_TYPE_EXTENSIONS = { note: 'md', daily: 'md', canvas: 'canvas', base: 'base', graph: null, web: null };

const CODE_TYPE_OPTIONS = [
    { id: 'json', label: 'JSON', ext: 'json' },
    { id: 'yaml', label: 'YAML', ext: 'yaml' },
    { id: 'js', label: 'JS', ext: 'js' },
    { id: 'py', label: 'PY', ext: 'py' },
    { id: 'html', label: 'HTML', ext: 'html' },
    { id: 'css', label: 'CSS', ext: 'css' }
];
const CODE_TYPE_GLYPHS = { json: '{ }', yaml: 'YML', js: 'JS', py: 'PY', html: '<>', css: '#' };
const CODE_RUNNERS = { py: 'python', js: 'node' };
const CODE_BOILERPLATE = {
    py: '# Nuovo script Python\n',
    js: '// Nuovo script JavaScript\nconsole.log("Hello DashBoarder");\n',
    json: '{\n\n}\n',
    yaml: '# Nuovo file YAML\n',
    html: '<!DOCTYPE html>\n<html>\n<head><title>New file</title></head>\n<body>\n\n</body>\n</html>\n',
    css: '/* Nuovo foglio di stile */\n'
};

const TEXT_EXTENSIONS = ['md', 'json', 'yaml', 'yml', 'js', 'py', 'html', 'css', 'txt'];
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
const MAX_HISTORY_ENTRIES = 50;

// ==========================================================================
// IMPOSTAZIONI DI PLUGIN (persistite via loadData/saveData di Obsidian,
// separate dalla configurazione della singola dashboard). Usate come
// default iniziali quando si configurano nuovi widget.
// ==========================================================================
const DEFAULT_PLUGIN_SETTINGS = {
    defaultTemplateFolder: 'Vault/Templates_01',
    defaultRawFolder: '00_RAW',
    defaultWikiFolder: '01_WIKI',
    defaultTheme: 'blue'
};

const SEARCH_CATEGORY_OPTIONS = [
    { id: 'all', label: 'All' },
    { id: 'notes', label: 'Notes', exts: ['md'] },
    { id: 'code', label: 'Code', exts: ['json', 'yaml', 'yml', 'js', 'py', 'html', 'css'] },
    { id: 'images', label: 'Images', exts: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }
];

class DashboardShellView extends obsidian.ItemView {
    constructor(leaf, plugin) {
        super(leaf);
        this.plugin = plugin;
        const pluginDefaults = plugin?.settings || DEFAULT_PLUGIN_SETTINGS;
        this.state = {
            gridColumns: 10,
            gridRows: 5,
            activeTheme: pluginDefaults.defaultTheme || 'blue',
            statusBarHeight: 48,
            widgets: [],
            customColors: [],
            backgroundFolder: '',
            backgroundImage: null
        };
        this.flyout = null;
        this._searchResultsBox = null;
        this._searchOutsideClick = null;
        this._directoryBrowsePath = null;
        this._changeLog = [];
    }

    getViewType() { return VIEW_TYPE_DASHBOARD; }
    getDisplayText() { return 'DashBoarder Shell'; }

    async onOpen() {
        await this.loadConfigFromVault();
        this.renderLayout();
    }

    // ======================================================================
    // COLORI: preset + personalizzati (inclusa sincronizzazione col tema
    // Obsidian attivo, es. Blue Topaz, AnuPpuccin...)
    // ======================================================================
    resolveTheme(themeKey) {
        if (THEME_COLORS[themeKey]) return THEME_COLORS[themeKey];
        const custom = (this.state.customColors || []).find(c => c.id === themeKey);
        if (custom) return { primary: custom.primary, secondary: custom.secondary };
        return THEME_COLORS.blue;
    }

    lightenColor(hex, amount) {
        const num = parseInt(hex.replace('#', ''), 16);
        let r = (num >> 16) & 255, g = (num >> 8) & 255, b = num & 255;
        r = Math.round(r + (255 - r) * amount);
        g = Math.round(g + (255 - g) * amount);
        b = Math.round(b + (255 - b) * amount);
        return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
    }

    getAllColorOptions() {
        const preset = THEME_ORDER.map(id => ({ id, hex: THEME_COLORS[id].primary }));
        const custom = (this.state.customColors || []).map(c => ({ id: c.id, hex: c.primary, label: c.label }));
        return [...preset, ...custom];
    }

    cssColorToHex(cssColor) {
        if (!cssColor) return null;
        const trimmed = cssColor.trim();
        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
            return this.normalizeHex(trimmed);
        }
        const tempEl = document.createElement('div');
        tempEl.style.color = trimmed;
        document.body.appendChild(tempEl);
        const computed = getComputedStyle(tempEl).color;
        document.body.removeChild(tempEl);
        const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) return null;
        const r = parseInt(match[1]), g = parseInt(match[2]), b = parseInt(match[3]);
        return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
    }

    normalizeHex(hex) {
        if (hex.length === 4) {
            return '#' + hex.slice(1).split('').map(c => c + c).join('');
        }
        return hex.toLowerCase();
    }

    syncThemeFromObsidian() {
        const probe = document.body;
        const styles = getComputedStyle(probe);
        const rawPrimary = styles.getPropertyValue('--interactive-accent').trim();
        const rawSecondary = styles.getPropertyValue('--interactive-accent-hover').trim();
        const primary = this.cssColorToHex(rawPrimary) || '#008AFF';
        const secondary = rawSecondary ? this.cssColorToHex(rawSecondary) : this.lightenColor(primary, 0.55);
        if (!primary) return null;
        return { primary, secondary: secondary || this.lightenColor(primary, 0.55) };
    }

    // ======================================================================
    // COLLISIONI: usate da spostamento, ridimensionamento e duplicazione
    // ======================================================================
    isAreaFree(x, y, w, h, excludeId) {
        if (x < 0 || y < 0 || x + w > this.state.gridColumns || y + h > this.state.gridRows) return false;
        return !this.state.widgets.some(w2 => {
            if (w2.id === excludeId) return false;
            const overlapX = x < w2.bounds.x + w2.bounds.w && x + w > w2.bounds.x;
            const overlapY = y < w2.bounds.y + w2.bounds.h && y + h > w2.bounds.y;
            return overlapX && overlapY;
        });
    }

    findFreeSlotForSize(w, h, excludeId, preferredX, preferredY) {
        if (this.isAreaFree(preferredX, preferredY, w, h, excludeId)) return { x: preferredX, y: preferredY };
        for (let y = 0; y <= this.state.gridRows - h; y++) {
            for (let x = 0; x <= this.state.gridColumns - w; x++) {
                if (this.isAreaFree(x, y, w, h, excludeId)) return { x, y };
            }
        }
        return { x: preferredX, y: preferredY };
    }

    // ======================================================================
    // LAYOUT PRINCIPALE (Griglia 10x5 + Status Bar)
    // ======================================================================
    renderLayout() {
        const rootContainer = this.containerEl;
        rootContainer.empty();
        Object.assign(rootContainer.style, {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            padding: '0',
            margin: '0',
            overflow: 'hidden',
            backgroundColor: 'var(--background-primary)',
            position: 'relative'
        });

        const gridContainer = rootContainer.createDiv();
        this.gridContainerEl = gridContainer;
        const currentBarHeight = this.state.statusBarHeight || 48;
        Object.assign(gridContainer.style, {
            display: 'grid',
            gridTemplateColumns: 'repeat(10, 1fr)',
            gridTemplateRows: 'repeat(5, 1fr)',
            gap: '12px',
            padding: '16px',
            flexGrow: '1',
            height: `calc(100% - ${currentBarHeight}px)`,
            boxSizing: 'border-box',
            position: 'relative'
        });
        this.applyBackgroundImage();

        const EMPTY_STYLE = {
            border: '2px dashed rgba(150, 150, 150, 0.3)',
            backgroundColor: 'rgba(255, 255, 255, 0.02)'
        };
        const HOVER_STYLE = {
            border: '3px solid #000000',
            backgroundColor: '#FFFFFF'
        };

        for (let r = 0; r < this.state.gridRows; r++) {
            for (let c = 0; c < this.state.gridColumns; c++) {
                const slot = gridContainer.createDiv();
                Object.assign(slot.style, {
                    borderRadius: '16px',
                    gridColumn: `${c + 1} / span 1`,
                    gridRow: `${r + 1} / span 1`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'background-color 0.12s ease, border-color 0.12s ease',
                    ...EMPTY_STYLE
                });
                slot.dataset.x = c.toString();
                slot.dataset.y = r.toString();

                slot.addEventListener('mouseenter', () => {
                    Object.assign(slot.style, HOVER_STYLE);
                    if (!slot.querySelector('.dashboarder-plus-icon')) {
                        const plus = slot.createEl('span', { text: '+', cls: 'dashboarder-plus-icon' });
                        plus.style.cssText = 'font-size:28px; font-weight:bold; color:#000000; pointer-events:none;';
                    }
                });
                slot.addEventListener('mouseleave', () => {
                    Object.assign(slot.style, EMPTY_STYLE);
                    const plus = slot.querySelector('.dashboarder-plus-icon');
                    if (plus) plus.remove();
                });

                slot.addEventListener('click', (e) => {
                    if (e.target === slot || e.target.classList?.contains('dashboarder-plus-icon')) {
                        this.openWidgetFlyout(c, r, slot);
                    }
                });
            }
        }

        for (const widgetConfig of this.state.widgets) {
            this.renderWidget(gridContainer, widgetConfig);
        }

        if (this.state.widgets.length === 0) {
            const hint = gridContainer.createDiv();
            Object.assign(hint.style, {
                position: 'absolute',
                left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
                textAlign: 'center', pointerEvents: 'none', zIndex: '5',
                color: 'var(--text-muted)', fontSize: '13px', maxWidth: '260px'
            });
            hint.createEl('div', { text: '👋' }).style.fontSize = '28px';
            hint.createEl('div', {
                text: 'Hover over a cell and click "+" to add your first widget.'
            }).style.cssText = 'margin-top:6px; line-height:1.4;';
        }

        this.renderStatusBar(rootContainer, gridContainer, currentBarHeight);
    }

    applyBackgroundImage() {
        if (!this.gridContainerEl) return;
        if (this.state.backgroundImage) {
            const file = this.app.vault.getAbstractFileByPath(this.state.backgroundImage);
            if (file instanceof obsidian.TFile) {
                const resourcePath = this.app.vault.getResourcePath(file);
                this.gridContainerEl.style.backgroundImage = `url("${resourcePath}")`;
                this.gridContainerEl.style.backgroundSize = 'cover';
                this.gridContainerEl.style.backgroundPosition = 'center';
                return;
            }
        }
        this.gridContainerEl.style.backgroundImage = '';
    }

    renderStatusBar(rootContainer, gridContainer, currentBarHeight) {
        const theme = this.resolveTheme(this.state.activeTheme);
        const statusBar = rootContainer.createDiv();
        Object.assign(statusBar.style, {
            height: `${currentBarHeight}px`,
            backgroundColor: theme.primary,
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 20px',
            fontWeight: 'bold',
            boxShadow: '0 -4px 12px rgba(0,0,0,0.15)',
            zIndex: '100',
            position: 'relative',
            userSelect: 'none'
        });

        const resizeHandle = statusBar.createDiv();
        Object.assign(resizeHandle.style, {
            position: 'absolute', top: '0', left: '0', width: '100%',
            height: '6px', cursor: 'ns-resize', backgroundColor: 'transparent'
        });

        let isResizing = false, startY = 0, startHeight = 0;
        resizeHandle.addEventListener('mousedown', (e) => {
            isResizing = true;
            startY = e.clientY;
            startHeight = statusBar.offsetHeight;
            document.body.style.cursor = 'ns-resize';
        });
        window.addEventListener('mousemove', (e) => {
            if (!isResizing) return;
            const deltaY = startY - e.clientY;
            const newHeight = Math.max(24, Math.min(300, startHeight + deltaY));
            statusBar.style.height = `${newHeight}px`;
            gridContainer.style.height = `calc(100% - ${newHeight}px)`;
            this.state.statusBarHeight = newHeight;
        });
        window.addEventListener('mouseup', async () => {
            if (isResizing) {
                isResizing = false;
                document.body.style.cursor = 'default';
                await this.saveConfigToVault();
            }
        });

        const occupiedCells = this.state.widgets.reduce((sum, w) => sum + (w.bounds.w * w.bounds.h), 0);
        const totalCells = this.state.gridColumns * this.state.gridRows;
        statusBar.createEl('span', { text: `DashBoarder Engine • ${occupiedCells}/${totalCells} cells used • ${this.state.widgets.length} widgets` });

        const rightGroup = statusBar.createDiv();
        rightGroup.style.cssText = 'display:flex; align-items:center; gap:8px;';

        const dragHandleIcon = rightGroup.createEl('span', { text: '⇕ Drag to resize' });
        Object.assign(dragHandleIcon.style, {
            cursor: 'ns-resize', fontSize: '12px', opacity: '0.8',
            padding: '2px 8px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: '4px'
        });

        const settingsBtn = rightGroup.createEl('span', { text: '⚙' });
        Object.assign(settingsBtn.style, {
            cursor: 'pointer', fontSize: '16px', lineHeight: '1',
            padding: '3px 9px', border: '1px solid rgba(255,255,255,0.4)', borderRadius: '4px'
        });
        settingsBtn.setAttribute('title', 'Dashboard Settings (color, background, import/export...)');
        settingsBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openDashboardSettingsFlyout();
        });
    }

    // ======================================================================
    // RENDER WIDGET PIAZZATI
    // ======================================================================
    renderWidget(container, config) {
        const theme = config.type === 'gemini-brain'
            ? this.resolveTheme(this.state.activeTheme)
            : this.resolveTheme(config.color);
        const widgetEl = container.createDiv();
        Object.assign(widgetEl.style, {
            gridColumn: `${config.bounds.x + 1} / span ${config.bounds.w}`,
            gridRow: `${config.bounds.y + 1} / span ${config.bounds.h}`,
            backgroundColor: theme.secondary,
            border: '3px solid #000000',
            borderRadius: '20px',
            padding: '10px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            zIndex: '10',
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
            overflow: 'hidden',
            position: 'relative'
        });

        if (config.type === 'gemini-brain') {
            this.buildGeminiWidget(widgetEl, config);
        } else if (config.type === 'open-file') {
            this.buildOpenFileWidget(widgetEl, config);
        } else if (config.type === 'run-code') {
            this.buildRunCodeWidget(widgetEl, config);
        } else if (config.type === 'new-window') {
            this.buildWindowWidget(widgetEl, config);
        } else if (config.type === 'search-bar') {
            this.buildSearchBarWidget(widgetEl, config);
        } else {
            const typeDef = WIDGET_TYPES.find(t => t.id === config.type);
            const title = config.customName || (typeDef ? typeDef.label : config.type);
            widgetEl.createEl('span', { text: config.customIcon || (typeDef ? typeDef.icon : '❔') })
                .style.cssText = 'font-size:22px;';
            widgetEl.createEl('h4', { text: title }).style.cssText =
                'margin:4px 0 0 0; font-size:13px; line-height:1.2;';
        }

        const issues = this.getWidgetValidityIssues(config);
        if (issues.length > 0) {
            widgetEl.style.border = '3px solid #cc0000';
            const badge = widgetEl.createEl('span', { text: '⚠' });
            badge.setAttribute('title', issues.join('\n'));
            Object.assign(badge.style, {
                position: 'absolute', top: '4px', left: '26px', zIndex: '55',
                width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '12px', background: '#cc0000', color: '#FFFFFF', borderRadius: '4px'
            });
        }

        this.attachResizeHandle(widgetEl, config);
        this.attachMoveHandle(widgetEl, config);
        this.attachWidgetActionBar(widgetEl, config);
    }

    // Individua riferimenti non piu' validi (Finestra eliminata, cartella
    // o script non trovati) senza bloccare nulla: solo un avviso visivo.
    getWidgetValidityIssues(config) {
        const issues = [];
        const s = config.settings || {};
        if (s.targetWindowId) {
            const exists = this.state.widgets.some(w => w.id === s.targetWindowId && w.type === 'new-window');
            if (!exists) issues.push('La Finestra assegnata non esiste piu\'.');
        }
        if (config.type === 'open-file' || config.type === 'run-code') {
            if (s.destinationFolder && !this.app.vault.getAbstractFileByPath(s.destinationFolder.replace(/\/+$/, ''))) {
                issues.push(`Destination folder not found: ${s.destinationFolder}`);
            }
        }
        if (config.type === 'open-file' && s.fileType === 'note' && s.templateName) {
            const tplPath = `${s.templateFolder}/${s.templateName}.md`;
            if (!this.app.vault.getAbstractFileByPath(tplPath)) {
                issues.push(`Template not found: ${tplPath}`);
            }
        }
        if (config.type === 'gemini-brain' && s.scriptPath) {
            if (!this.findScriptInVault(s.scriptPath)) {
                issues.push(`Script not found in vault: ${s.scriptPath}`);
            }
        }
        return issues;
    }

    attachResizeHandle(widgetEl, config) {
        const handle = widgetEl.createDiv();
        handle.setAttribute('draggable', 'false');
        Object.assign(handle.style, {
            position: 'absolute',
            right: '2px',
            bottom: '2px',
            width: '16px',
            height: '16px',
            cursor: 'nwse-resize',
            zIndex: '50',
            background: 'linear-gradient(135deg, transparent 50%, rgba(0,0,0,0.45) 50%)',
            borderRadius: '0 0 6px 0'
        });

        handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();

            const startX = e.clientX;
            const startY = e.clientY;
            const startW = config.bounds.w;
            const startH = config.bounds.h;
            const gridRect = this.gridContainerEl.getBoundingClientRect();
            const cellPitchX = gridRect.width / this.state.gridColumns;
            const cellPitchY = gridRect.height / this.state.gridRows;
            document.body.style.cursor = 'nwse-resize';

            const onMouseMove = (e2) => {
                const deltaX = e2.clientX - startX;
                const deltaY = e2.clientY - startY;
                const deltaCols = Math.round(deltaX / cellPitchX);
                const deltaRows = Math.round(deltaY / cellPitchY);
                const maxW = this.state.gridColumns - config.bounds.x;
                const maxH = this.state.gridRows - config.bounds.y;
                const newW = Math.min(maxW, Math.max(1, startW + deltaCols));
                const newH = Math.min(maxH, Math.max(1, startH + deltaRows));
                if ((newW !== config.bounds.w || newH !== config.bounds.h) &&
                    this.isAreaFree(config.bounds.x, config.bounds.y, newW, newH, config.id)) {
                    config.bounds.w = newW;
                    config.bounds.h = newH;
                    widgetEl.style.gridColumn = `${config.bounds.x + 1} / span ${newW}`;
                    widgetEl.style.gridRow = `${config.bounds.y + 1} / span ${newH}`;
                }
            };
            const onMouseUp = async () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
                document.body.style.cursor = 'default';
                await this.saveConfigToVault();
                this.renderLayout();
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
        });
    }

    // Maniglia di spostamento: trascina per cambiare cella di partenza del
    // widget (x/y). Non entra in celle occupate da altri widget.
    attachMoveHandle(widgetEl, config) {
        const handle = widgetEl.createDiv();
        handle.setAttribute('draggable', 'false');
        handle.setText('✥');
        handle.setAttribute('title', 'Drag to move the widget');
        Object.assign(handle.style, {
            position: 'absolute',
            left: '4px',
            top: '4px',
            width: '18px',
            height: '18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '13px',
            lineHeight: '1',
            color: 'rgba(0,0,0,0.55)',
            background: 'rgba(255,255,255,0.55)',
            borderRadius: '4px',
            cursor: 'grab',
            zIndex: '50',
            userSelect: 'none'
        });

        handle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            handle.style.cursor = 'grabbing';

            const startX = e.clientX;
            const startY = e.clientY;
            const startBoundsX = config.bounds.x;
            const startBoundsY = config.bounds.y;
            const gridRect = this.gridContainerEl.getBoundingClientRect();
            const cellPitchX = gridRect.width / this.state.gridColumns;
            const cellPitchY = gridRect.height / this.state.gridRows;
            widgetEl.style.zIndex = '200';
            widgetEl.style.opacity = '0.85';
            document.body.style.cursor = 'grabbing';

            const onMouseMove = (e2) => {
                const deltaX = e2.clientX - startX;
                const deltaY = e2.clientY - startY;
                const deltaCols = Math.round(deltaX / cellPitchX);
                const deltaRows = Math.round(deltaY / cellPitchY);
                const maxX = this.state.gridColumns - config.bounds.w;
                const maxY = this.state.gridRows - config.bounds.h;
                const newX = Math.min(maxX, Math.max(0, startBoundsX + deltaCols));
                const newY = Math.min(maxY, Math.max(0, startBoundsY + deltaRows));
                if ((newX !== config.bounds.x || newY !== config.bounds.y) &&
                    this.isAreaFree(newX, newY, config.bounds.w, config.bounds.h, config.id)) {
                    config.bounds.x = newX;
                    config.bounds.y = newY;
                    widgetEl.style.gridColumn = `${newX + 1} / span ${config.bounds.w}`;
                    widgetEl.style.gridRow = `${newY + 1} / span ${config.bounds.h}`;
                }
            };
            const onMouseUp = async () => {
                window.removeEventListener('mousemove', onMouseMove);
                window.removeEventListener('mouseup', onMouseUp);
                handle.style.cursor = 'grab';
                widgetEl.style.zIndex = '10';
                widgetEl.style.opacity = '1';
                document.body.style.cursor = 'default';
                await this.saveConfigToVault();
                this.renderLayout();
            };
            window.addEventListener('mousemove', onMouseMove);
            window.addEventListener('mouseup', onMouseUp);
        });
    }

    // Barra azioni (modifica / duplica / elimina), in alto a destra,
    // semitrasparente finche' non passi il mouse sul widget.
    attachWidgetActionBar(widgetEl, config) {
        const bar = widgetEl.createDiv();
        Object.assign(bar.style, {
            position: 'absolute', top: '4px', right: '4px', zIndex: '55',
            display: 'flex', gap: '3px', opacity: '0.3', transition: 'opacity 0.15s ease'
        });
        widgetEl.addEventListener('mouseenter', () => { bar.style.opacity = '1'; });
        widgetEl.addEventListener('mouseleave', () => { bar.style.opacity = '0.3'; });

        const makeBtn = (text, title, onClick) => {
            const b = bar.createEl('span', { text });
            b.setAttribute('title', title);
            b.setAttribute('draggable', 'false');
            Object.assign(b.style, {
                width: '18px', height: '18px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '11px', background: 'rgba(255,255,255,0.65)', borderRadius: '4px', cursor: 'pointer'
            });
            b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
            return b;
        };

        makeBtn('✏️', 'Edit widget', () => this.openWidgetFlyout(config.bounds.x, config.bounds.y, null, config));
        makeBtn('⧉', 'Duplicate widget', () => this.duplicateWidget(config));
        makeBtn('🗑', 'Delete widget', () => this.deleteWidget(config));
    }

    async duplicateWidget(config) {
        const clone = JSON.parse(JSON.stringify(config));
        clone.id = `${config.type}_${Date.now()}`;
        const placement = this.findFreeSlotForSize(
            config.bounds.w, config.bounds.h, config.id,
            config.bounds.x + config.bounds.w, config.bounds.y
        );
        clone.bounds = { x: placement.x, y: placement.y, w: config.bounds.w, h: config.bounds.h };
        this.state.widgets.push(clone);
        this.pushHistoryEntry(`Widget duplicato: ${config.type}${config.customName ? ` ("${config.customName}")` : ''}`);
        await this.saveConfigToVault();
        this.renderLayout();
        new obsidian.Notice('Widget duplicated.');
    }

    async deleteWidget(config) {
        if (!confirm(`Eliminare il widget "${config.customName || config.type}"? L'azione non è reversibile.`)) return;
        const idx = this.state.widgets.findIndex(w => w.id === config.id);
        if (idx === -1) return;
        this.state.widgets.splice(idx, 1);
        // Sgancia eventuali riferimenti di altri widget a questa Finestra eliminata
        this.state.widgets.forEach(w => {
            if (w.settings && w.settings.targetWindowId === config.id) {
                w.settings.targetWindowId = null;
            }
        });
        this.pushHistoryEntry(`Widget eliminato: ${config.type}${config.customName ? ` ("${config.customName}")` : ''}`);
        await this.saveConfigToVault();
        this.renderLayout();
        new obsidian.Notice('Widget deleted.');
    }

    buildGeminiWidget(parent, config) {
        config.settings = config.settings || {};
        const pd = this.plugin?.settings || DEFAULT_PLUGIN_SETTINGS;
        if (!config.settings.scriptPath) config.settings.scriptPath = 'gemini_brain.py';
        if (!config.settings.rawFolderPath) config.settings.rawFolderPath = pd.defaultRawFolder || '00_RAW';
        if (!config.settings.wikiFolderPath) config.settings.wikiFolderPath = pd.defaultWikiFolder || '01_WIKI';

        const isExpanded = (config.bounds.w * config.bounds.h) > 1;

        parent.addEventListener('dragover', (e) => {
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
            parent.style.outline = '3px dashed #000000';
        });
        parent.addEventListener('dragleave', () => { parent.style.outline = 'none'; });
        parent.addEventListener('drop', async (e) => {
            e.preventDefault();
            parent.style.outline = 'none';
            const filePath = e.dataTransfer?.getData('text/plain');
            if (filePath) await this.moveFileToRawFolder(config, filePath);
        });

        const logoContainer = parent.createDiv();
        logoContainer.style.textAlign = 'center';
        logoContainer.innerHTML = `
            <svg style="width:48px; height:48px; fill:#008AFF; cursor:pointer;" viewBox="0 0 24 24">
                <path d="M12 0L14.59 9.41L24 12L14.59 14.59L12 24L9.41 14.59L0 12L9.41 9.41L12 0Z"/>
            </svg>`;
        const btn = logoContainer.querySelector('svg');
        btn?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.executeGeminiScript(config, "");
        });

        const input = parent.createEl('input', { type: 'text', placeholder: 'Type a prompt...' });
        Object.assign(input.style, {
            width: '100%', borderRadius: '24px', border: '2px solid #000000',
            padding: '8px 16px', backgroundColor: '#FFFFFF', color: '#000000',
            outline: 'none', boxSizing: 'border-box'
        });
        input.addEventListener('click', (e) => e.stopPropagation());
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const promptText = input.value.trim();
                this.executeGeminiScript(config, promptText);
                input.value = '';
            }
        });

        if (isExpanded) {
            const syncBtn = parent.createEl('button', { text: '🔄 Sync .py' });
            syncBtn.style.cssText = 'font-size:10px; padding:4px 8px; border-radius:6px; border:none; cursor:pointer; margin-top:6px; align-self:center; background:rgba(0,0,0,0.7); color:#fff;';
            syncBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.syncScriptConfig(config);
            });

            const history = config.settings.promptHistory || [];
            if (history.length > 0) {
                const historyBox = parent.createDiv();
                historyBox.style.cssText = 'margin-top:6px; max-height:70px; overflow-y:auto; font-size:9px; background:rgba(255,255,255,0.45); border-radius:6px; padding:4px;';
                historyBox.createEl('div', { text: 'Prompt history (one-way):' }).style.cssText =
                    'font-weight:bold; margin-bottom:2px;';
                history.forEach(p => {
                    const row = historyBox.createDiv({ text: `• ${p.text}` });
                    row.setAttribute('title', new Date(p.timestamp).toLocaleString());
                    row.style.cssText = 'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
                });
            }
        }
    }

    findScriptInVault(scriptName) {
        const direct = this.app.vault.getAbstractFileByPath(scriptName);
        if (direct instanceof obsidian.TFile) return direct;
        const baseName = scriptName.split('/').pop();
        const allFiles = this.app.vault.getAllLoadedFiles().filter(f => f instanceof obsidian.TFile);
        return allFiles.find(f => f.name === baseName) || null;
    }

    executeGeminiScript(config, prompt) {
        const scriptName = config.settings?.scriptPath || 'gemini_brain.py';
        const scriptFile = this.findScriptInVault(scriptName);
        if (!scriptFile) {
            new obsidian.Notice(`Script "${scriptName}" not found in the vault. Check the name in the widget configuration.`);
            return;
        }

        if (prompt) {
            config.settings.promptHistory = config.settings.promptHistory || [];
            config.settings.promptHistory.unshift({ text: prompt, timestamp: new Date().toISOString() });
            config.settings.promptHistory = config.settings.promptHistory.slice(0, 10);
            this.saveConfigToVault();
            this.renderLayout();
        }

        new obsidian.Notice('Starting Second Brain Gemini processing...');
        const vaultBasePath = this.app.vault.adapter.getBasePath();
        const fullScriptPath = path.join(vaultBasePath, scriptFile.path);
        const command = `python "${fullScriptPath}" --prompt "${prompt.replace(/"/g, '\\"')}"`;

        child_process.exec(command, (error, stdout, stderr) => {
            if (error) {
                if (error.code === 'ENOENT' || /not recognized|comando non trovato|command not found/i.test(error.message)) {
                    new obsidian.Notice('Command "python" not found in system PATH. Install Python and make sure it is accessible from the command line, then try again.');
                } else {
                    new obsidian.Notice(`Python execution error: ${error.message}`);
                }
                console.error(stderr);
                return;
            }
            new obsidian.Notice(`Gemini Brain completed!\n${stdout}`);
            this.pushHistoryEntry(`Gemini Brain executed (script: ${scriptFile.path}) with prompt: "${prompt}"`);
            this.saveConfigToVault();
        });
    }

    async syncScriptConfig(config) {
        const scriptName = config.settings?.scriptPath || 'gemini_brain.py';
        const scriptFile = this.findScriptInVault(scriptName);
        if (!scriptFile) {
            new obsidian.Notice(`Script "${scriptName}" not found in the vault.`);
            return;
        }
        let content = await this.app.vault.read(scriptFile);
        const desired = {
            API_KEY: config.settings.apiKey || '',
            RAW_DIR: config.settings.rawFolderPath || '',
            WIKI_DIR: config.settings.wikiFolderPath || ''
        };
        let changed = false;
        Object.entries(desired).forEach(([key, value]) => {
            if (!value) return;
            const regex = new RegExp(`^(${key}\\s*=\\s*)["'][^"']*["']`, 'm');
            if (regex.test(content)) {
                const updated = content.replace(regex, `$1"${value}"`);
                if (updated !== content) { content = updated; changed = true; }
            }
        });
        if (!changed) {
            new obsidian.Notice('The .py file is already aligned with the widget configuration (or the fields are empty).');
            return;
        }
        await this.app.vault.modify(scriptFile, content);
        this.pushHistoryEntry(`Script .py synced: ${scriptFile.path}`);
        await this.saveConfigToVault();
        new obsidian.Notice(`Script "${scriptFile.name}" updated with the widget values.`);
    }

    async moveFileToRawFolder(config, filePath) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (!(file instanceof obsidian.TFile)) {
            new obsidian.Notice('File not found for moving.');
            return;
        }
        const rawFolder = (config.settings.rawFolderPath || '00_RAW').replace(/\/+$/, '').replace(/^\/+/, '');
        await this.ensureFolderExists(rawFolder);
        const destPath = `${rawFolder}/${file.name}`;
        try {
            await this.app.fileManager.renameFile(file, destPath);
            new obsidian.Notice(`Moved "${file.name}" to ${rawFolder}/`);
        } catch (e) {
            new obsidian.Notice(`File move error: ${e.message}`);
            console.error(e);
        }
    }

    // ======================================================================
    // WIDGET: "APRI NUOVA FINESTRA"
    // ======================================================================
    buildWindowWidget(parent, config) {
        parent.style.padding = '0';
        config.settings = config.settings || {};
        if (!config.settings.viewMode) config.settings.viewMode = 'preview';

        const toolbar = parent.createDiv();
        Object.assign(toolbar.style, {
            display: 'flex', justifyContent: 'flex-end', gap: '4px',
            padding: '4px 6px', flexShrink: '0'
        });
        const previewBtn = toolbar.createEl('button', { text: '👁' });
        const editBtn = toolbar.createEl('button', { text: '✏️' });
        [previewBtn, editBtn].forEach(b => {
            b.style.cssText = 'border:none; border-radius:6px; padding:2px 8px; cursor:pointer; font-size:13px;';
        });
        const refreshToolbar = () => {
            const isPreview = config.settings.viewMode === 'preview';
            previewBtn.style.background = isPreview ? '#000000' : 'rgba(0,0,0,0.15)';
            previewBtn.style.color = isPreview ? '#FFFFFF' : '#000000';
            editBtn.style.background = !isPreview ? '#000000' : 'rgba(0,0,0,0.15)';
            editBtn.style.color = !isPreview ? '#FFFFFF' : '#000000';
        };
        refreshToolbar();

        const contentArea = parent.createDiv();
        Object.assign(contentArea.style, {
            flexGrow: '1', overflow: 'auto', padding: '6px 10px',
            boxSizing: 'border-box', fontSize: '13px', minHeight: '0'
        });

        const label = parent.createEl('div', { text: config.customName || 'Window' });
        label.style.cssText = 'font-weight:bold; font-size:12px; padding:6px 10px; text-align:left; flex-shrink:0;';

        const filePath = config.settings.currentFilePath;

        const updateDraggable = () => {
            if (filePath && config.settings.viewMode !== 'edit') {
                parent.setAttribute('draggable', 'true');
                parent.style.cursor = 'grab';
            } else {
                parent.removeAttribute('draggable');
                parent.style.cursor = 'default';
            }
        };
        updateDraggable();
        parent.addEventListener('dragstart', (e) => {
            if (!filePath || config.settings.viewMode === 'edit') { e.preventDefault(); return; }
            e.dataTransfer.setData('text/plain', filePath);
            e.dataTransfer.effectAllowed = 'move';
        });

        const renderContent = async () => {
            contentArea.empty();
            if (!filePath) return;
            const file = this.app.vault.getAbstractFileByPath(filePath);
            if (!(file instanceof obsidian.TFile)) {
                contentArea.setText(`File not found: ${filePath}`);
                return;
            }
            if (!TEXT_EXTENSIONS.includes(file.extension)) {
                this.renderExternalFileCard(contentArea, file);
                return;
            }

            if (config.settings.viewMode === 'edit') {
                const textarea = contentArea.createEl('textarea');
                Object.assign(textarea.style, {
                    width: '100%', height: '100%', resize: 'none', border: 'none', outline: 'none',
                    background: 'rgba(255,255,255,0.6)', fontFamily: 'var(--font-monospace, monospace)',
                    fontSize: '12px', boxSizing: 'border-box', padding: '4px'
                });
                const currentContent = await this.app.vault.read(file);
                textarea.value = currentContent;
                let saveTimeout = null;
                textarea.addEventListener('input', () => {
                    clearTimeout(saveTimeout);
                    saveTimeout = setTimeout(async () => {
                        try { await this.app.vault.modify(file, textarea.value); }
                        catch (e) { console.error('Save error:', e); }
                    }, 600);
                });
                textarea.addEventListener('blur', async () => {
                    clearTimeout(saveTimeout);
                    try { await this.app.vault.modify(file, textarea.value); } catch (e) { console.error(e); }
                });
            } else if (file.extension === 'md') {
                const markdown = await this.app.vault.read(file);
                try {
                    if (obsidian.MarkdownRenderer.render) {
                        await obsidian.MarkdownRenderer.render(this.app, markdown, contentArea, file.path, this);
                    } else {
                        await obsidian.MarkdownRenderer.renderMarkdown(markdown, contentArea, file.path, this);
                    }
                } catch (e) {
                    console.error('Markdown rendering error:', e);
                    contentArea.setText(markdown);
                }
            } else {
                const rawContent = await this.app.vault.read(file);
                const pre = contentArea.createEl('pre');
                pre.style.cssText = 'margin:0; white-space:pre-wrap; font-family:var(--font-monospace, monospace); font-size:12px;';
                pre.setText(rawContent);
            }
        };

        previewBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            config.settings.viewMode = 'preview';
            refreshToolbar();
            renderContent();
            updateDraggable();
            this.saveConfigToVault();
        });
        editBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            config.settings.viewMode = 'edit';
            refreshToolbar();
            renderContent();
            updateDraggable();
            this.saveConfigToVault();
        });

        renderContent();
    }

    renderExternalFileCard(contentArea, file) {
        const wrapper = contentArea.createDiv();
        wrapper.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; height:100%; gap:8px; text-align:center; padding:8px; box-sizing:border-box;';
        const iconMap = { canvas: '🖌️', base: '🧱' };
        wrapper.createEl('span', { text: iconMap[file.extension] || '📦' }).style.fontSize = '32px';
        wrapper.createEl('div', { text: file.name }).style.cssText = 'font-size:12px; font-weight:bold; word-break:break-word;';
        wrapper.createEl('div', {
            text: `Files with .${file.extension} extension require Obsidian's native editor and cannot be rendered inside this simulated Window.`
        }).style.cssText = 'font-size:10px; color:#444; line-height:1.3;';
        const openBtn = wrapper.createEl('button', { text: 'Open in a real Obsidian tab' });
        openBtn.style.cssText = 'background:#000000; color:#FFFFFF; border:none; border-radius:8px; padding:6px 12px; font-size:11px; cursor:pointer;';
        openBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.app.workspace.getLeaf(true).openFile(file);
        });
    }

    // ======================================================================
    // WIDGET: "PULSANTE DI APERTURA FILE"
    // ======================================================================
    buildOpenFileWidget(parent, config) {
        const title = config.customName ||
            (FILE_TYPE_OPTIONS.find(f => f.id === config.settings.fileType)?.label) || 'Apri File';
        parent.createEl('div', { text: title }).style.cssText =
            'font-size:11px; font-weight:bold; color:#000; margin-bottom:4px; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';

        const capacity = Math.max(1, config.bounds.w * config.bounds.h);
        const files = config.settings.createdFiles || [];

        const grid = parent.createDiv();
        Object.assign(grid.style, {
            display: 'grid',
            gridTemplateColumns: `repeat(${config.bounds.w}, 1fr)`,
            gridAutoRows: '1fr',
            gap: '4px',
            flexGrow: '1',
            minHeight: '0'
        });

        files.slice(0, capacity).forEach(fileEntry => {
            const icon = grid.createDiv();
            icon.setAttribute('title', fileEntry.name);
            Object.assign(icon.style, {
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: '8px', cursor: 'pointer',
                padding: '2px', overflow: 'hidden'
            });
            icon.createEl('span', { text: this.getFileTypeIcon(config.settings.fileType) }).style.fontSize = '18px';
            icon.createEl('span', { text: fileEntry.name }).style.cssText =
                'font-size:9px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            icon.addEventListener('click', (e) => {
                e.stopPropagation();
                this.displayFileInWindowWidget(config.settings.targetWindowId, fileEntry.path);
            });
        });

        if (files.length < capacity) {
            const addIcon = grid.createDiv();
            addIcon.setAttribute('title', 'Create new file');
            Object.assign(addIcon.style, {
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '2px dashed rgba(0,0,0,0.45)', borderRadius: '8px', cursor: 'pointer',
                fontSize: '20px', fontWeight: 'bold', color: 'rgba(0,0,0,0.6)'
            });
            addIcon.setText('+');
            addIcon.addEventListener('click', async (e) => {
                e.stopPropagation();
                await this.createFileForWidget(config);
            });
        }
    }

    getFileTypeIcon(fileType) {
        return FILE_TYPE_ICONS[fileType] || '📄';
    }

    async createFileForWidget(config) {
        const fileType = config.settings.fileType;
        const ext = FILE_TYPE_EXTENSIONS[fileType];

        if (fileType === 'graph') {
            const executed = this.app.commands?.executeCommandById?.('graph:open');
            if (!executed) {
                new obsidian.Notice('Cannot open Graph view: command not available in this version of Obsidian.');
            }
            return;
        }
        if (fileType === 'web') {
            const url = (config.settings.webUrl || '').trim();
            if (!url) {
                new obsidian.Notice('Set a URL first in this button\'s configuration.');
                return;
            }
            this.openWebUrl(url);
            return;
        }
        if (fileType === 'base' && !this.app.internalPlugins?.plugins?.bases) {
            new obsidian.Notice('Warning: the "Base" type requires an Obsidian version with the Bases plugin enabled.');
        }

        const destFolder = (config.settings.destinationFolder || '').replace(/\/+$/, '').replace(/^\/+/, '');
        if (destFolder) {
            await this.ensureFolderExists(destFolder);
        }

        const existingCount = (config.settings.createdFiles || []).length;
        const baseName = config.customName ||
            (FILE_TYPE_OPTIONS.find(f => f.id === fileType)?.label) || 'File';
        const fileName = `${baseName}_${String(existingCount + 1).padStart(2, '0')}`;
        const fullPath = destFolder ? `${destFolder}/${fileName}.${ext}` : `${fileName}.${ext}`;

        let content = '';
        if (fileType === 'note' && config.settings.templateName) {
            const templatePath = `${config.settings.templateFolder}/${config.settings.templateName}.md`;
            const templateFile = this.app.vault.getAbstractFileByPath(templatePath);
            if (templateFile instanceof obsidian.TFile) {
                content = await this.app.vault.read(templateFile);
            } else {
                new obsidian.Notice(`Template not found: ${templatePath}`);
            }
        }
        if (fileType === 'daily') {
            const todayStr = new Date().toISOString().slice(0, 10);
            content = content || `# ${todayStr}\n`;
        }
        if (fileType === 'canvas' && !content) {
            content = JSON.stringify({ nodes: [], edges: [] });
        }

        try {
            const createdFile = await this.app.vault.create(fullPath, content);
            config.settings.createdFiles = config.settings.createdFiles || [];
            config.settings.createdFiles.push({ name: fileName, path: createdFile.path });
            this.pushHistoryEntry(`File created: ${createdFile.path}`);
            await this.saveConfigToVault();
            this.renderLayout();
            await this.displayFileInWindowWidget(config.settings.targetWindowId, createdFile.path);
        } catch (e) {
            new obsidian.Notice(`File creation error: ${e.message}`);
            console.error(e);
        }
    }

    // ======================================================================
    // WIDGET: "PULSANTE DI ESECUZIONE CODICE"
    // ======================================================================
    buildRunCodeWidget(parent, config) {
        const typeDef = CODE_TYPE_OPTIONS.find(t => t.id === config.settings.codeType);
        const title = config.customName || (typeDef ? typeDef.label : 'Run Code');
        parent.createEl('div', { text: title }).style.cssText =
            'font-size:11px; font-weight:bold; color:#000; margin-bottom:4px; text-align:center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';

        const capacity = Math.max(1, config.bounds.w * config.bounds.h);
        const files = config.settings.createdFiles || [];

        const grid = parent.createDiv();
        Object.assign(grid.style, {
            display: 'grid',
            gridTemplateColumns: `repeat(${config.bounds.w}, 1fr)`,
            gridAutoRows: '1fr',
            gap: '4px',
            flexGrow: '1',
            minHeight: '0'
        });

        const runnable = ['py', 'js'].includes(config.settings.codeType);

        files.slice(0, capacity).forEach(fileEntry => {
            const icon = grid.createDiv();
            icon.setAttribute('title', fileEntry.name + (runnable ? ' (click to run)' : ' (click to view)'));
            Object.assign(icon.style, {
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                backgroundColor: 'rgba(255,255,255,0.55)', borderRadius: '8px', cursor: 'pointer',
                padding: '2px', overflow: 'hidden'
            });
            icon.createEl('span', { text: this.getCodeTypeGlyph(config.settings.codeType) }).style.cssText =
                'font-size:14px; font-weight:bold; font-family:var(--font-monospace, monospace);';
            icon.createEl('span', { text: fileEntry.name }).style.cssText =
                'font-size:9px; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            icon.addEventListener('click', (e) => {
                e.stopPropagation();
                if (runnable) {
                    this.executeCodeFile(config, fileEntry.path);
                } else {
                    this.displayFileInWindowWidget(config.settings.targetWindowId, fileEntry.path);
                }
            });
        });

        if (files.length < capacity) {
            const addIcon = grid.createDiv();
            addIcon.setAttribute('title', 'Create new code file');
            Object.assign(addIcon.style, {
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '2px dashed rgba(0,0,0,0.45)', borderRadius: '8px', cursor: 'pointer',
                fontSize: '20px', fontWeight: 'bold', color: 'rgba(0,0,0,0.6)'
            });
            addIcon.setText('+');
            addIcon.addEventListener('click', async (e) => {
                e.stopPropagation();
                await this.createCodeFileForWidget(config);
            });
        }
    }

    getCodeTypeGlyph(codeType) {
        return CODE_TYPE_GLYPHS[codeType] || '{ }';
    }

    async createCodeFileForWidget(config) {
        const codeType = config.settings.codeType;
        const typeDef = CODE_TYPE_OPTIONS.find(t => t.id === codeType);
        const ext = typeDef ? typeDef.ext : 'txt';

        const destFolder = (config.settings.destinationFolder || '').replace(/\/+$/, '').replace(/^\/+/, '');
        if (destFolder) {
            await this.ensureFolderExists(destFolder);
        }

        const existingCount = (config.settings.createdFiles || []).length;
        const baseName = config.customName || (typeDef ? typeDef.label : 'Codice');
        const fileName = `${baseName}_${String(existingCount + 1).padStart(2, '0')}`;
        const fullPath = destFolder ? `${destFolder}/${fileName}.${ext}` : `${fileName}.${ext}`;
        const content = CODE_BOILERPLATE[codeType] || '';

        try {
            const createdFile = await this.app.vault.create(fullPath, content);
            config.settings.createdFiles = config.settings.createdFiles || [];
            config.settings.createdFiles.push({ name: fileName, path: createdFile.path });
            this.pushHistoryEntry(`Code file created: ${createdFile.path}`);
            await this.saveConfigToVault();
            this.renderLayout();

            if (['py', 'js'].includes(codeType)) {
                this.executeCodeFile(config, createdFile.path);
            } else {
                await this.displayFileInWindowWidget(config.settings.targetWindowId, createdFile.path);
            }
        } catch (e) {
            new obsidian.Notice(`Code file creation error: ${e.message}`);
            console.error(e);
        }
    }

    executeCodeFile(config, filePath) {
        const runner = CODE_RUNNERS[config.settings.codeType];
        if (!runner) {
            new obsidian.Notice('This file type is not executable: it will be displayed in the assigned Window, if configured.');
            this.displayFileInWindowWidget(config.settings.targetWindowId, filePath);
            return;
        }
        const vaultBasePath = this.app.vault.adapter.getBasePath();
        const fullPath = path.join(vaultBasePath, filePath);
        new obsidian.Notice(`Running ${path.basename(filePath)}...`);
        child_process.exec(`${runner} "${fullPath}"`, (error, stdout, stderr) => {
            if (error) {
                if (error.code === 'ENOENT' || /not recognized|comando non trovato|command not found/i.test(error.message)) {
                    new obsidian.Notice(`Command "${runner}" not found in system PATH. Install it and make sure it is accessible from the command line, then try again.`);
                } else {
                    new obsidian.Notice(`Execution error: ${error.message}`);
                }
                console.error(stderr);
                return;
            }
            new obsidian.Notice(`Executed: ${path.basename(filePath)}\n${stdout || '(no output)'}`);
            this.pushHistoryEntry(`Code script executed: ${filePath}`);
            this.saveConfigToVault();
        });
    }

    // ======================================================================
    // WIDGET: "BARRA DI RICERCA"
    // ======================================================================
    buildSearchBarWidget(parent, config) {
        parent.style.overflow = 'visible';
        config.settings = config.settings || {};

        const isCollapsed = config.bounds.w === 1 && config.bounds.h === 1;

        if (isCollapsed) {
            Object.assign(parent.style, { alignItems: 'center', justifyContent: 'center' });
            const icon = parent.createEl('span', { text: '🔍' });
            icon.style.cssText = 'font-size:26px; cursor:pointer;';
            icon.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openFloatingSearchInput(config, icon);
            });
            return;
        }

        const row = parent.createDiv();
        row.style.cssText = 'display:flex; align-items:center; gap:6px; background:#FFFFFF; border-radius:20px; padding:6px 12px; border:2px solid #000000;';
        row.createEl('span', { text: '🔍' }).style.fontSize = '16px';
        const input = row.createEl('input', { type: 'text', placeholder: 'Search...' });
        input.style.cssText = 'flex-grow:1; border:none; outline:none; background:transparent; font-size:13px; min-width:0;';
        input.addEventListener('click', (e) => e.stopPropagation());

        const categorySelect = row.createEl('select');
        categorySelect.style.cssText = 'border:none; background:transparent; font-size:10px; cursor:pointer; flex-shrink:0;';
        SEARCH_CATEGORY_OPTIONS.forEach(cat => {
            const opt = categorySelect.createEl('option', { text: cat.label, value: cat.id });
            if ((config.settings.searchCategory || 'all') === cat.id) opt.selected = true;
        });
        categorySelect.addEventListener('click', (e) => e.stopPropagation());
        categorySelect.addEventListener('change', () => {
            config.settings.searchCategory = categorySelect.value;
            this.saveConfigToVault();
            this.showFloatingResults(row, input.value.trim(), config);
        });

        input.addEventListener('focus', () => {
            this.showFloatingResults(row, input.value.trim(), config);
        });
        input.addEventListener('input', () => {
            this.showFloatingResults(row, input.value.trim(), config);
        });
    }

    getDisplayName(f) {
        return f.basename || f.name || '';
    }

    searchVault(query, scopeFolder, category) {
        const q = query.toLowerCase();
        let items = this.app.vault.getAllLoadedFiles().filter(
            f => (f instanceof obsidian.TFile || f instanceof obsidian.TFolder) && f.path !== '/'
        );
        if (scopeFolder) {
            const scope = scopeFolder.replace(/^\/+|\/+$/g, '');
            items = items.filter(f => f.path.startsWith(scope));
        }
        const categoryDef = SEARCH_CATEGORY_OPTIONS.find(c => c.id === category);
        if (categoryDef && categoryDef.exts) {
            items = items.filter(f => f instanceof obsidian.TFolder || categoryDef.exts.includes(f.extension?.toLowerCase()));
        }
        const primary = [];
        const secondary = [];
        items.forEach(f => {
            const base = this.getDisplayName(f).toLowerCase();
            if (!base) return;
            if (base.startsWith(q)) {
                primary.push(f);
            } else if (base.includes(q) || f.path.toLowerCase().includes(q)) {
                secondary.push(f);
            }
        });
        const byName = (a, b) => this.getDisplayName(a).localeCompare(this.getDisplayName(b));
        primary.sort(byName);
        secondary.sort(byName);
        return { primary: primary.slice(0, 8), secondary: secondary.slice(0, 8) };
    }

    renderSearchResults(box, query, config) {
        box.empty();
        if (!query) return;
        const { primary, secondary } = this.searchVault(query, config.settings.searchScope, config.settings.searchCategory);
        if (primary.length === 0 && secondary.length === 0) {
            box.createEl('div', { text: 'No results' }).style.cssText = 'padding:8px 10px; font-size:12px; color:#888;';
            return;
        }
        const renderSection = (label, items) => {
            if (items.length === 0) return;
            box.createEl('div', { text: label }).style.cssText =
                'padding:6px 10px 2px; font-size:11px; font-weight:bold; color:#555;';
            items.forEach(f => {
                const row = box.createDiv();
                row.setAttribute('title', f.path);
                row.style.cssText = 'display:flex; justify-content:space-between; gap:8px; padding:5px 10px; cursor:pointer; font-size:12px; border-radius:6px;';
                row.createEl('span', { text: this.getDisplayName(f) }).style.cssText =
                    'overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
                row.createEl('span', {
                    text: f instanceof obsidian.TFolder ? 'Folder' : `File .${f.extension}`
                }).style.cssText = 'color:#888; font-size:10px; flex-shrink:0;';
                row.addEventListener('mouseenter', () => row.style.background = 'rgba(0,0,0,0.06)');
                row.addEventListener('mouseleave', () => row.style.background = 'transparent');
                row.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (f instanceof obsidian.TFile) {
                        this.displayFileInWindowWidget(config.settings.targetWindowId, f.path);
                    }
                    this.closeFloatingSearchResults();
                    const floatingInput = this.containerEl.querySelector('.dashboarder-search-floating-input');
                    if (floatingInput) floatingInput.remove();
                });
            });
        };
        renderSection('Primary Results', primary);
        renderSection('Secondary Results', secondary);
    }

    showFloatingResults(anchorEl, query, config) {
        this.closeFloatingSearchResults(false);
        const anchorRect = anchorEl.getBoundingClientRect();
        const containerRect = this.containerEl.getBoundingClientRect();
        const panel = this.containerEl.createDiv({ cls: 'dashboarder-search-results' });
        Object.assign(panel.style, {
            position: 'absolute',
            left: `${anchorRect.left - containerRect.left}px`,
            top: `${anchorRect.bottom - containerRect.top + 4}px`,
            display: 'flex',
            alignItems: 'stretch',
            zIndex: '2000',
            border: '2px solid #000000',
            borderRadius: '10px',
            overflow: 'hidden',
            boxShadow: '0 8px 20px rgba(0,0,0,0.3)'
        });
        this._searchResultsBox = panel;

        if (query) {
            const resultsCol = panel.createDiv();
            Object.assign(resultsCol.style, {
                width: `${Math.max(200, anchorRect.width)}px`,
                maxHeight: '260px',
                overflow: 'auto',
                background: '#FFFFFF',
                borderRight: '2px solid #000000',
                padding: '4px 0'
            });
            this.renderSearchResults(resultsCol, query, config);
        }

        const directoryCol = panel.createDiv();
        Object.assign(directoryCol.style, {
            width: '180px',
            maxHeight: '260px',
            overflow: 'auto',
            background: '#FFFFFF',
            padding: '6px',
            boxSizing: 'border-box'
        });
        if (this._directoryBrowsePath === null || this._directoryBrowsePath === undefined) {
            this._directoryBrowsePath = config.settings.searchScope || '';
        }
        this.renderDirectoryPanel(directoryCol, config);

        this._searchOutsideClick = (e) => {
            if (!panel.contains(e.target) && e.target !== anchorEl && !anchorEl.contains?.(e.target)) {
                this.closeFloatingSearchResults();
            }
        };
        setTimeout(() => document.addEventListener('mousedown', this._searchOutsideClick), 0);
    }

    renderDirectoryPanel(container, config) {
        container.empty();
        const currentPath = this._directoryBrowsePath || '';

        container.createEl('div', { text: 'Directory' }).style.cssText =
            'font-weight:bold; font-size:11px; margin-bottom:4px; border-bottom:1px solid #ccc; padding-bottom:2px;';

        const pathLabel = container.createEl('div', { text: currentPath || 'Vault (root)' });
        pathLabel.setAttribute('title', currentPath || '/');
        pathLabel.style.cssText = 'font-size:10px; color:#888; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';

        if (currentPath) {
            const upRow = container.createDiv({ text: '⬆ ..' });
            upRow.style.cssText = 'font-size:12px; padding:3px 4px; cursor:pointer; border-radius:4px; color:#555;';
            upRow.addEventListener('mouseenter', () => upRow.style.background = 'rgba(0,0,0,0.06)');
            upRow.addEventListener('mouseleave', () => upRow.style.background = 'transparent');
            upRow.addEventListener('click', (e) => {
                e.stopPropagation();
                const parts = currentPath.split('/').filter(Boolean);
                parts.pop();
                this._directoryBrowsePath = parts.join('/');
                this.renderDirectoryPanel(container, config);
            });
        }

        const folder = currentPath
            ? this.app.vault.getAbstractFileByPath(currentPath)
            : this.app.vault.getRoot();

        if (!(folder instanceof obsidian.TFolder)) {
            container.createEl('div', { text: '(folder not found)' }).style.cssText = 'font-size:11px; color:#888;';
            return;
        }

        const children = [...folder.children].sort((a, b) => {
            const aFolder = a instanceof obsidian.TFolder;
            const bFolder = b instanceof obsidian.TFolder;
            if (aFolder !== bFolder) return aFolder ? -1 : 1;
            return this.getDisplayName(a).localeCompare(this.getDisplayName(b));
        });

        if (children.length === 0) {
            container.createEl('div', { text: '(empty)' }).style.cssText = 'font-size:11px; color:#888;';
        }

        children.forEach(child => {
            const isFolder = child instanceof obsidian.TFolder;
            const row = container.createDiv();
            row.setAttribute('title', child.path);
            row.setText((isFolder ? '📁 ' : '📄 ') + this.getDisplayName(child));
            row.style.cssText = 'font-size:12px; padding:3px 4px; cursor:pointer; border-radius:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
            row.addEventListener('mouseenter', () => row.style.background = 'rgba(0,0,0,0.06)');
            row.addEventListener('mouseleave', () => row.style.background = 'transparent');
            row.addEventListener('click', (e) => {
                e.stopPropagation();
                if (isFolder) {
                    this._directoryBrowsePath = child.path;
                    this.renderDirectoryPanel(container, config);
                } else {
                    this.displayFileInWindowWidget(config.settings.targetWindowId, child.path);
                    this.closeFloatingSearchResults();
                    const floatingInput = this.containerEl.querySelector('.dashboarder-search-floating-input');
                    if (floatingInput) floatingInput.remove();
                }
            });
        });
    }

    closeFloatingSearchResults(resetBrowsePath = true) {
        if (this._searchResultsBox) { this._searchResultsBox.remove(); this._searchResultsBox = null; }
        if (this._searchOutsideClick) {
            document.removeEventListener('mousedown', this._searchOutsideClick);
            this._searchOutsideClick = null;
        }
        if (resetBrowsePath) this._directoryBrowsePath = null;
    }

    openFloatingSearchInput(config, anchorEl) {
        this.closeFloatingSearchResults();
        const existingInput = this.containerEl.querySelector('.dashboarder-search-floating-input');
        if (existingInput) existingInput.remove();

        const anchorRect = anchorEl.getBoundingClientRect();
        const containerRect = this.containerEl.getBoundingClientRect();
        const inputBox = this.containerEl.createDiv({ cls: 'dashboarder-search-floating-input' });
        Object.assign(inputBox.style, {
            position: 'absolute',
            left: `${anchorRect.left - containerRect.left}px`,
            top: `${anchorRect.bottom - containerRect.top + 4}px`,
            display: 'flex', alignItems: 'center', gap: '6px',
            background: '#FFFFFF', border: '2px solid #000000', borderRadius: '20px',
            padding: '6px 12px', zIndex: '2000', width: '260px', boxSizing: 'border-box'
        });
        inputBox.createEl('span', { text: '🔍' }).style.fontSize = '14px';
        const input = inputBox.createEl('input', { type: 'text', placeholder: 'Search...' });
        input.style.cssText = 'flex-grow:1; border:none; outline:none; font-size:13px; min-width:0;';
        input.addEventListener('click', (e) => e.stopPropagation());

        const categorySelect = inputBox.createEl('select');
        categorySelect.style.cssText = 'border:none; background:transparent; font-size:10px; cursor:pointer; flex-shrink:0;';
        SEARCH_CATEGORY_OPTIONS.forEach(cat => {
            const opt = categorySelect.createEl('option', { text: cat.label, value: cat.id });
            if ((config.settings.searchCategory || 'all') === cat.id) opt.selected = true;
        });
        categorySelect.addEventListener('click', (e) => e.stopPropagation());
        categorySelect.addEventListener('change', () => {
            config.settings.searchCategory = categorySelect.value;
            this.saveConfigToVault();
            this.showFloatingResults(inputBox, input.value.trim(), config);
        });

        input.addEventListener('input', () => this.showFloatingResults(inputBox, input.value.trim(), config));
        this.showFloatingResults(inputBox, '', config);
        setTimeout(() => input.focus(), 0);

        const outsideClick = (e) => {
            const stillOverResults = this._searchResultsBox && this._searchResultsBox.contains(e.target);
            if (!inputBox.contains(e.target) && !stillOverResults && e.target !== anchorEl) {
                inputBox.remove();
                this.closeFloatingSearchResults();
                document.removeEventListener('mousedown', outsideClick);
            }
        };
        setTimeout(() => document.addEventListener('mousedown', outsideClick), 0);
    }

    // Apre un URL nella scheda reale del core plugin "Web viewer" se
    // disponibile e abilitato; altrimenti ricade sul browser di sistema.
    // Usa solo API pubbliche/documentate (nessun internals non ufficiale),
    // per restare compatibile con un'eventuale pubblicazione community.
    openWebUrl(url) {
        const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
        try {
            const leaf = this.app.workspace.getLeaf(true);
            leaf.setViewState({ type: 'webviewer', state: { url: normalizedUrl } })
                .then(() => this.app.workspace.revealLeaf(leaf))
                .catch(() => {
                    leaf.detach();
                    this.openInSystemBrowser(normalizedUrl);
                });
        } catch (e) {
            this.openInSystemBrowser(normalizedUrl);
        }
    }

    openInSystemBrowser(url) {
        try {
            require('electron').shell.openExternal(url);
        } catch (e) {
            window.open(url, '_blank');
        }
        new obsidian.Notice('Web Viewer not available: opened in system browser. You can enable "Web viewer" in Settings > Core plugins to open it inside Obsidian.');
    }

    async ensureFolderExists(folderPath) {
        const existing = this.app.vault.getAbstractFileByPath(folderPath);
        if (existing) return;
        try {
            await this.app.vault.createFolder(folderPath);
        } catch (e) {
            // Puo' gia' esistere: si ignora l'errore.
        }
    }

    async displayFileInWindowWidget(windowWidgetId, filePath) {
        if (!windowWidgetId) {
            new obsidian.Notice('No destination Window configured for this button. Edit the widget and assign one.');
            return;
        }
        const windowWidget = this.state.widgets.find(w => w.id === windowWidgetId && w.type === 'new-window');
        if (!windowWidget) {
            new obsidian.Notice('The configured destination Window no longer exists. Assign a new Window to this button.');
            return;
        }
        windowWidget.settings = windowWidget.settings || {};
        windowWidget.settings.currentFilePath = filePath;
        windowWidget.settings.viewMode = 'preview';
        await this.saveConfigToVault();
        this.renderLayout();
    }

    // ======================================================================
    // MENU IMPOSTAZIONI DASHBOARD (icona ⚙ nella status bar)
    // ======================================================================
    openDashboardSettingsFlyout() {
        this.closeFlyout();
        this.closeFloatingSearchResults();
        const theme = this.resolveTheme(this.state.activeTheme);

        const overlay = this.containerEl.createDiv();
        Object.assign(overlay.style, {
            position: 'absolute',
            left: '16px',
            bottom: `${(this.state.statusBarHeight || 48) + 16}px`,
            zIndex: '2000',
            display: 'flex',
            alignItems: 'stretch',
            gap: '2px',
            boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
            borderRadius: '14px',
            overflow: 'hidden'
        });
        this.flyout = overlay;

        const menuCol = overlay.createDiv();
        Object.assign(menuCol.style, {
            backgroundColor: theme.secondary,
            border: `3px solid ${theme.primary}`,
            padding: '14px',
            minWidth: '230px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
        });

        const panelCol = overlay.createDiv();
        Object.assign(panelCol.style, {
            backgroundColor: theme.secondary,
            border: `3px solid ${theme.primary}`,
            padding: '14px',
            minWidth: '260px',
            maxWidth: '300px',
            display: 'none',
            flexDirection: 'column',
            gap: '8px'
        });

        const items = [
            { id: 'color', label: 'Change dashboard bar color' },
            { id: 'background', label: 'Change background image' },
            { id: 'openfile', label: 'Open file in widget window' },
            { id: 'importexport', label: 'Export / Import configuration' }
        ];
        const menuItems = {};
        items.forEach(it => {
            const el = menuCol.createEl('div', { text: it.label });
            Object.assign(el.style, {
                color: '#FFFFFF', fontWeight: 'bold', fontSize: '13px', cursor: 'pointer',
                paddingBottom: '6px', borderBottom: '2px solid rgba(255,255,255,0.6)'
            });
            el.addEventListener('click', () => {
                Object.values(menuItems).forEach(x => x.style.opacity = '0.65');
                el.style.opacity = '1';
                panelCol.style.display = 'flex';
                if (it.id === 'color') this.renderColorPanel(panelCol);
                else if (it.id === 'background') this.renderBackgroundPanel(panelCol);
                else if (it.id === 'importexport') this.renderImportExportPanel(panelCol);
                else this.renderOpenInWindowPanel(panelCol);
            });
            menuItems[it.id] = el;
        });

        this._flyoutOutsideClick = (e) => {
            if (this.flyout && !this.flyout.contains(e.target)) this.closeFlyout();
        };
        setTimeout(() => document.addEventListener('mousedown', this._flyoutOutsideClick), 0);
    }

    renderColorPanel(panelCol) {
        panelCol.empty();
        panelCol.style.display = 'flex';

        const syncBtn = panelCol.createEl('button', { text: '🎨 Match active Obsidian theme' });
        syncBtn.style.cssText = 'background:#000000; color:#FFFFFF; border:none; border-radius:8px; padding:8px; font-size:12px; cursor:pointer; margin-bottom:10px;';
        syncBtn.setAttribute('title', 'Reads --interactive-accent from the current Obsidian theme (e.g. Blue Topaz, AnuPpuccin...)');
        syncBtn.addEventListener('click', async () => {
            const synced = this.syncThemeFromObsidian();
            if (!synced || !synced.primary) {
                new obsidian.Notice('Could not read the colors of the active Obsidian theme.');
                return;
            }
            this.state.customColors = (this.state.customColors || []).filter(c => c.id !== 'obsidian-theme');
            this.state.customColors.push({
                id: 'obsidian-theme', primary: synced.primary, secondary: synced.secondary, label: 'Tema Obsidian'
            });
            this.state.activeTheme = 'obsidian-theme';
            this.pushHistoryEntry('Dashboard color synced with the active Obsidian theme.');
            await this.saveConfigToVault();
            this.closeFlyout();
            this.renderLayout();
        });

        panelCol.createEl('div', { text: 'Base colors' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px; margin-bottom:2px;';

        const dotsRow = panelCol.createDiv();
        dotsRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:8px; margin-bottom:8px;';
        this.getAllColorOptions().forEach(c => {
            const dot = dotsRow.createDiv();
            dot.setAttribute('title', c.label || c.hex);
            Object.assign(dot.style, {
                width: '26px', height: '26px', borderRadius: '50%', backgroundColor: c.hex,
                cursor: 'pointer',
                border: this.state.activeTheme === c.id ? '3px solid #000000' : '2px solid #FFFFFF'
            });
            dot.addEventListener('click', async () => {
                this.state.activeTheme = c.id;
                await this.saveConfigToVault();
                this.closeFlyout();
                this.renderLayout();
            });
        });

        const addRow = panelCol.createDiv();
        addRow.style.cssText = 'display:flex; align-items:center; gap:8px;';
        addRow.createEl('span', { text: 'Add custom color' }).style.cssText =
            'color:#FFFFFF; font-size:12px;';
        const colorInput = addRow.createEl('input', { type: 'color' });
        colorInput.style.cssText = 'width:32px; height:32px; border:none; cursor:pointer; background:none; padding:0;';
        colorInput.addEventListener('input', async () => {
            const hex = colorInput.value.toLowerCase();
            const id = `custom_${Date.now()}`;
            this.state.customColors = this.state.customColors || [];
            this.state.customColors.push({ id, primary: hex, secondary: this.lightenColor(hex, 0.55) });
            this.state.activeTheme = id;
            await this.saveConfigToVault();
            this.closeFlyout();
            this.renderLayout();
        });
    }

    renderBackgroundPanel(panelCol) {
        panelCol.empty();
        panelCol.style.display = 'flex';
        panelCol.style.flexDirection = 'column';
        panelCol.style.gap = '6px';

        panelCol.createEl('div', { text: 'Background images folder' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px;';
        const folderInput = panelCol.createEl('input', {
            type: 'text',
            value: this.state.backgroundFolder || '',
            placeholder: 'Vault/Background_Folder'
        });
        folderInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid #FFFFFF; border-radius:8px; padding:6px; background:rgba(255,255,255,0.2); color:#FFFFFF;';

        const listBox = panelCol.createDiv();
        listBox.style.cssText = 'background:#FFFFFF; border-radius:8px; padding:6px; max-height:140px; overflow-y:auto; display:flex; flex-direction:column; gap:2px;';

        panelCol.createEl('div', { text: 'Preview' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:4px;';
        const previewBox = panelCol.createDiv();
        Object.assign(previewBox.style, {
            width: '100%', height: '90px', borderRadius: '10px', border: '2px solid #000000',
            backgroundSize: 'cover', backgroundPosition: 'center', backgroundColor: '#eeeeee'
        });

        const removeBtn = panelCol.createEl('button', { text: 'Remove background' });
        removeBtn.style.cssText = 'margin-top:4px; background:#000000; color:#FFFFFF; border:none; border-radius:8px; padding:6px; cursor:pointer; font-size:12px;';
        removeBtn.addEventListener('click', async () => {
            this.state.backgroundImage = null;
            await this.saveConfigToVault();
            this.applyBackgroundImage();
            previewBox.style.backgroundImage = '';
            refreshList();
        });

        const refreshList = () => {
            listBox.empty();
            const folderPath = (folderInput.value || '').replace(/\/+$/, '').replace(/^\/+/, '');
            const folder = folderPath ? this.app.vault.getAbstractFileByPath(folderPath) : null;
            if (!(folder instanceof obsidian.TFolder)) {
                listBox.createEl('div', { text: '(folder not found in vault)' }).style.cssText = 'font-size:11px; color:#888;';
                return;
            }
            const imageFiles = folder.children.filter(
                f => f instanceof obsidian.TFile && IMAGE_EXTENSIONS.includes(f.extension.toLowerCase())
            );
            if (imageFiles.length === 0) {
                listBox.createEl('div', { text: '(no images found)' }).style.cssText = 'font-size:11px; color:#888;';
            }
            imageFiles.forEach(f => {
                const row = listBox.createEl('div', { text: f.name });
                row.style.cssText = 'font-size:12px; padding:3px 6px; cursor:pointer; border-radius:4px;' +
                    (this.state.backgroundImage === f.path ? ' background:#ddd; font-weight:bold;' : '');
                row.addEventListener('click', async () => {
                    this.state.backgroundImage = f.path;
                    this.state.backgroundFolder = folderPath;
                    previewBox.style.backgroundImage = `url("${this.app.vault.getResourcePath(f)}")`;
                    await this.saveConfigToVault();
                    this.applyBackgroundImage();
                    refreshList();
                });
            });
            const currentSelected = imageFiles.find(f => f.path === this.state.backgroundImage);
            if (currentSelected) {
                previewBox.style.backgroundImage = `url("${this.app.vault.getResourcePath(currentSelected)}")`;
            }
        };
        refreshList();
        folderInput.addEventListener('change', () => {
            this.state.backgroundFolder = folderInput.value;
            refreshList();
        });
    }

    renderOpenInWindowPanel(panelCol) {
        panelCol.empty();
        panelCol.style.display = 'flex';
        panelCol.style.flexDirection = 'column';
        panelCol.style.gap = '6px';

        const theme = this.resolveTheme(this.state.activeTheme);
        panelCol.createEl('div', { text: 'Choose destination Window' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px;';

        const windowWidgets = this.state.widgets.filter(w => w.type === 'new-window');
        let selectedWindowId = windowWidgets[0]?.id || null;

        if (windowWidgets.length === 0) {
            panelCol.createEl('div', {
                text: 'No Window widget present. Create one first from the widget menu ("+" icon).'
            }).style.cssText = 'color:#FFFFFF; font-size:11px; font-style:italic;';
        } else {
            const winRow = panelCol.createDiv();
            winRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px;';
            windowWidgets.forEach(w => {
                const btn = winRow.createEl('button', { text: w.customName || 'Window' });
                this.styleChoiceButton(btn, theme, selectedWindowId === w.id);
                btn.addEventListener('click', () => {
                    selectedWindowId = w.id;
                    winRow.querySelectorAll('button').forEach(b => this.styleChoiceButton(b, theme, false));
                    this.styleChoiceButton(btn, theme, true);
                });
            });
        }

        panelCol.createEl('div', { text: 'Choose a file from the vault' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:6px;';
        const dirBox = panelCol.createDiv();
        dirBox.style.cssText = 'background:#FFFFFF; border-radius:8px; padding:6px; max-height:160px; overflow-y:auto;';

        this._directoryBrowsePath = '';
        const pseudoConfig = { settings: { get targetWindowId() { return selectedWindowId; } } };
        this.renderDirectoryPanel(dirBox, pseudoConfig);
    }

    // ======================================================================
    // ESPORTA / IMPORTA CONFIGURAZIONE
    // ======================================================================
    renderImportExportPanel(panelCol) {
        panelCol.empty();
        panelCol.style.display = 'flex';
        panelCol.style.flexDirection = 'column';
        panelCol.style.gap = '8px';

        panelCol.createEl('div', { text: 'Export configuration' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px;';
        const exportBtn = panelCol.createEl('button', { text: '⬇ Export as .json file' });
        exportBtn.style.cssText = 'background:#000000; color:#FFFFFF; border:none; border-radius:8px; padding:8px; font-size:12px; cursor:pointer;';
        exportBtn.addEventListener('click', async () => {
            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const fileName = `DashBoarder_Export_${stamp}.json`;
            try {
                await this.app.vault.create(fileName, JSON.stringify(this.state, null, 2));
                new obsidian.Notice(`Configuration exported to "${fileName}" (vault root).`);
                this.pushHistoryEntry(`Configuration exported: ${fileName}`);
                await this.saveConfigToVault();
            } catch (e) {
                new obsidian.Notice(`Export error: ${e.message}`);
            }
        });

        panelCol.createEl('div', { text: 'Import configuration' }).style.cssText =
            'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:8px;';
        panelCol.createEl('div', {
            text: 'Replaces the current one. Choose a .json file from the vault:'
        }).style.cssText = 'color:#FFFFFF; font-size:11px;';

        const dirBox = panelCol.createDiv();
        dirBox.style.cssText = 'background:#FFFFFF; border-radius:8px; padding:6px; max-height:160px; overflow-y:auto;';
        this._directoryBrowsePath = '';
        this.renderJsonPickerPanel(dirBox);
    }

    renderJsonPickerPanel(container) {
        container.empty();
        const currentPath = this._directoryBrowsePath || '';

        const pathLabel = container.createEl('div', { text: currentPath || 'Vault (root)' });
        pathLabel.style.cssText = 'font-size:10px; color:#888; margin-bottom:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';

        if (currentPath) {
            const upRow = container.createDiv({ text: '⬆ ..' });
            upRow.style.cssText = 'font-size:12px; padding:3px 4px; cursor:pointer; border-radius:4px; color:#555;';
            upRow.addEventListener('click', (e) => {
                e.stopPropagation();
                const parts = currentPath.split('/').filter(Boolean);
                parts.pop();
                this._directoryBrowsePath = parts.join('/');
                this.renderJsonPickerPanel(container);
            });
        }

        const folder = currentPath ? this.app.vault.getAbstractFileByPath(currentPath) : this.app.vault.getRoot();
        if (!(folder instanceof obsidian.TFolder)) {
            container.createEl('div', { text: '(folder not found)' }).style.cssText = 'font-size:11px; color:#888;';
            return;
        }

        const children = [...folder.children]
            .filter(f => (f instanceof obsidian.TFolder) || (f instanceof obsidian.TFile && f.extension === 'json'))
            .sort((a, b) => {
                const aFolder = a instanceof obsidian.TFolder, bFolder = b instanceof obsidian.TFolder;
                if (aFolder !== bFolder) return aFolder ? -1 : 1;
                return this.getDisplayName(a).localeCompare(this.getDisplayName(b));
            });

        if (children.length === 0) {
            container.createEl('div', { text: '(no folders or .json files here)' }).style.cssText = 'font-size:11px; color:#888;';
        }

        children.forEach(child => {
            const isFolder = child instanceof obsidian.TFolder;
            const row = container.createDiv();
            row.setAttribute('title', child.path);
            row.setText((isFolder ? '📁 ' : '🗂️ ') + this.getDisplayName(child));
            row.style.cssText = 'font-size:12px; padding:3px 4px; cursor:pointer; border-radius:4px;';
            row.addEventListener('mouseenter', () => row.style.background = 'rgba(0,0,0,0.06)');
            row.addEventListener('mouseleave', () => row.style.background = 'transparent');
            row.addEventListener('click', async (e) => {
                e.stopPropagation();
                if (isFolder) {
                    this._directoryBrowsePath = child.path;
                    this.renderJsonPickerPanel(container);
                } else {
                    await this.importConfigFromFile(child);
                }
            });
        });
    }

    async importConfigFromFile(file) {
        if (!confirm(`Importare "${file.name}"? La configurazione attuale della dashboard verra' sostituita.`)) return;
        try {
            const content = await this.app.vault.read(file);
            const parsed = JSON.parse(content);
            if (!parsed || !Array.isArray(parsed.widgets)) {
                new obsidian.Notice('The file does not appear to be a valid DashBoarder configuration (missing "widgets").');
                return;
            }
            this.state = Object.assign({
                gridColumns: 10, gridRows: 5, activeTheme: 'blue', statusBarHeight: 48,
                widgets: [], customColors: [], backgroundFolder: '', backgroundImage: null
            }, parsed);
            this.pushHistoryEntry(`Configuration imported from: ${file.path}`);
            await this.saveConfigToVault();
            this.closeFlyout();
            this.renderLayout();
            new obsidian.Notice('Configuration imported successfully.');
        } catch (e) {
            new obsidian.Notice(`Import error: ${e.message}`);
            console.error(e);
        }
    }

    // ======================================================================
    // SISTEMA DI FLYOUT DI CONFIGURAZIONE WIDGET (creazione E modifica)
    // ======================================================================
    openWidgetFlyout(x, y, targetSlot, existingConfig = null) {
        this.closeFlyout();

        const theme = this.resolveTheme(this.state.activeTheme);
        const isEditMode = !!existingConfig;
        const pd = this.plugin?.settings || DEFAULT_PLUGIN_SETTINGS;

        const draft = {
            type: isEditMode ? existingConfig.type : null,
            x, y,
            customName: isEditMode ? (existingConfig.customName || '') : '',
            customIcon: isEditMode ? (existingConfig.customIcon || '') : '',
            color: isEditMode ? existingConfig.color : this.state.activeTheme,
            settings: isEditMode
                ? JSON.parse(JSON.stringify(existingConfig.settings || {}))
                : {
                    fileType: 'note',
                    codeType: 'py',
                    targetWindowId: null,
                    templateFolder: pd.defaultTemplateFolder || 'Vault/Cartella_Modelli_01',
                    templateName: '',
                    destinationFolder: '',
                    searchScope: '',
                    searchCategory: 'all',
                    webUrl: '',
                    createdFiles: []
                }
        };

        const overlay = this.containerEl.createDiv();
        Object.assign(overlay.style, {
            position: 'absolute',
            left: '16px',
            bottom: `${(this.state.statusBarHeight || 48) + 16}px`,
            zIndex: '2000',
            display: 'flex',
            alignItems: 'stretch',
            gap: '2px',
            boxShadow: '0 8px 28px rgba(0,0,0,0.35)',
            borderRadius: '14px',
            overflow: 'hidden'
        });
        this.flyout = overlay;

        const menuCol = overlay.createDiv();
        Object.assign(menuCol.style, {
            backgroundColor: theme.secondary,
            border: `3px solid ${theme.primary}`,
            padding: '14px',
            minWidth: '230px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
        });

        const fieldsCol = overlay.createDiv();
        Object.assign(fieldsCol.style, {
            backgroundColor: theme.secondary,
            borderTop: `3px solid ${theme.primary}`,
            borderBottom: `3px solid ${theme.primary}`,
            padding: '14px',
            minWidth: '300px',
            maxWidth: '340px',
            display: 'none',
            flexDirection: 'column',
            gap: '10px'
        });

        const styleCol = overlay.createDiv();
        Object.assign(styleCol.style, {
            backgroundColor: theme.secondary,
            border: `3px solid ${theme.primary}`,
            padding: '14px',
            minWidth: '250px',
            display: 'none',
            flexDirection: 'column',
            gap: '8px'
        });

        const sectionLabel = (parent, text) => {
            const el = parent.createEl('div', { text });
            el.style.cssText = 'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:6px;';
            return el;
        };

        const renderWindowPicker = () => {
            sectionLabel(fieldsCol, 'Choose Window to display in');
            const windowWidgets = this.state.widgets.filter(w => w.type === 'new-window');
            if (windowWidgets.length === 0) {
                fieldsCol.createEl('div', {
                    text: 'No Window widget present in the dashboard. First create an "Open New Window" widget to select it here.'
                }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4; font-style:italic;';
                draft.settings.targetWindowId = null;
            } else {
                if (!windowWidgets.find(w => w.id === draft.settings.targetWindowId)) {
                    draft.settings.targetWindowId = windowWidgets[0].id;
                }
                const winRow = fieldsCol.createDiv();
                winRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px;';
                windowWidgets.forEach(w => {
                    const label = w.customName || 'Window';
                    const btn = winRow.createEl('button', { text: label });
                    this.styleChoiceButton(btn, theme, draft.settings.targetWindowId === w.id);
                    btn.addEventListener('click', () => {
                        draft.settings.targetWindowId = w.id;
                        renderFieldsColumn();
                    });
                });
            }
        };

        const renderFieldsColumn = () => {
            fieldsCol.empty();
            fieldsCol.style.display = 'flex';

            if (draft.type === 'open-file') {
                sectionLabel(fieldsCol, 'Choose file type');
                const typeRow = fieldsCol.createDiv();
                typeRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px;';
                FILE_TYPE_OPTIONS.forEach(ft => {
                    const btn = typeRow.createEl('button', { text: ft.label });
                    this.styleChoiceButton(btn, theme, draft.settings.fileType === ft.id);
                    btn.addEventListener('click', () => {
                        draft.settings.fileType = ft.id;
                        renderFieldsColumn();
                        renderStyleColumn();
                    });
                });

                if (draft.settings.fileType !== 'graph' && draft.settings.fileType !== 'web') {
                    renderWindowPicker();
                } else if (draft.settings.fileType === 'graph') {
                    fieldsCol.createEl('div', {
                        text: 'The "Graph" type opens Obsidian\'s global Graph view directly in a real tab: no destination Window required.'
                    }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4;';
                } else {
                    fieldsCol.createEl('div', {
                        text: 'The "Website" type opens the URL in a real Obsidian tab (Web Viewer) or in the system browser: no destination Window required.'
                    }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4;';
                }

                if (draft.settings.fileType === 'web') {
                    sectionLabel(fieldsCol, 'URL to open');
                    const urlInput = fieldsCol.createEl('input', {
                        type: 'text', value: draft.settings.webUrl || '', placeholder: 'https://example.com'
                    });
                    urlInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                        theme.primary + '; border-radius:8px; padding:6px; background:#FFFFFF;';
                    urlInput.addEventListener('input', () => { draft.settings.webUrl = urlInput.value; });
                }

                if (draft.settings.fileType === 'note') {
                    sectionLabel(fieldsCol, 'Choose Template (if Note)');
                    const tplBox = fieldsCol.createDiv();
                    tplBox.style.cssText = 'background:#FFFFFF; border:2px solid ' + theme.primary +
                        '; border-radius:8px; padding:6px; max-height:130px; overflow-y:auto;';

                    const folderInput = tplBox.createEl('input', {
                        type: 'text', value: draft.settings.templateFolder
                    });
                    folderInput.style.cssText = 'width:100%; box-sizing:border-box; font-weight:bold; font-size:12px; border:none; border-bottom:1px solid #ccc; margin-bottom:4px;';
                    folderInput.addEventListener('input', () => { draft.settings.templateFolder = folderInput.value; });

                    const listBox = tplBox.createDiv();
                    listBox.style.cssText = 'display:flex; flex-direction:column; gap:2px; margin-bottom:4px;';

                    const refreshTemplateList = () => {
                        listBox.empty();
                        const folder = this.app.vault.getAbstractFileByPath(draft.settings.templateFolder);
                        if (folder instanceof obsidian.TFolder) {
                            const mdFiles = folder.children.filter(f => f instanceof obsidian.TFile && f.extension === 'md');
                            if (mdFiles.length === 0) {
                                listBox.createEl('div', { text: '(no .md templates in this folder)' }).style.cssText = 'font-size:11px; color:#888;';
                            }
                            mdFiles.forEach(f => {
                                const row = listBox.createEl('div', { text: f.basename });
                                row.style.cssText = 'font-size:12px; padding:2px 4px; cursor:pointer; border-radius:4px;' +
                                    (draft.settings.templateName === f.basename ? ` background:${theme.secondary};` : '');
                                row.addEventListener('click', () => {
                                    draft.settings.templateName = f.basename;
                                    refreshTemplateList();
                                });
                            });
                        } else {
                            listBox.createEl('div', { text: '(folder not found in vault)' }).style.cssText = 'font-size:11px; color:#888;';
                        }
                    };
                    refreshTemplateList();
                    folderInput.addEventListener('change', refreshTemplateList);
                }

                if (!['graph', 'web'].includes(draft.settings.fileType)) {
                    sectionLabel(fieldsCol, 'Type destination folder for files');
                    const destInput = fieldsCol.createEl('input', {
                        type: 'text',
                        value: draft.settings.destinationFolder,
                        placeholder: 'Vault/Folder_01'
                    });
                    destInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                        theme.primary + '; border-radius:8px; padding:6px; background:#FFFFFF;';
                    destInput.addEventListener('input', () => { draft.settings.destinationFolder = destInput.value; });
                }

            } else if (draft.type === 'run-code') {
                sectionLabel(fieldsCol, 'Choose code type');
                const typeRow = fieldsCol.createDiv();
                typeRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px;';
                CODE_TYPE_OPTIONS.forEach(ct => {
                    const btn = typeRow.createEl('button', { text: ct.label });
                    this.styleChoiceButton(btn, theme, draft.settings.codeType === ct.id);
                    btn.addEventListener('click', () => {
                        draft.settings.codeType = ct.id;
                        renderFieldsColumn();
                        renderStyleColumn();
                    });
                });

                const runnable = ['py', 'js'].includes(draft.settings.codeType);
                if (runnable) {
                    fieldsCol.createEl('div', {
                        text: `On click, the file will be run with "${CODE_RUNNERS[draft.settings.codeType]}" and the output shown as a notification.`
                    }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4;';
                } else {
                    renderWindowPicker();
                }

                sectionLabel(fieldsCol, 'Script destination folder');
                const destInput = fieldsCol.createEl('input', {
                    type: 'text',
                    value: draft.settings.destinationFolder,
                    placeholder: 'Vault/Scripts_01'
                });
                destInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                    theme.primary + '; border-radius:8px; padding:6px; background:#FFFFFF;';
                destInput.addEventListener('input', () => { draft.settings.destinationFolder = destInput.value; });

            } else if (draft.type === 'search-bar') {
                sectionLabel(fieldsCol, 'Search scope folder (optional)');
                const scopeInput = fieldsCol.createEl('input', {
                    type: 'text',
                    value: draft.settings.searchScope,
                    placeholder: 'Vault/Subfolder (empty = entire vault)'
                });
                scopeInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                    theme.primary + '; border-radius:8px; padding:6px; background:#FFFFFF;';
                scopeInput.addEventListener('input', () => { draft.settings.searchScope = scopeInput.value; });

                renderWindowPicker();

            } else if (draft.type === 'gemini-brain') {
                if (!draft.settings.scriptPath) draft.settings.scriptPath = 'gemini_brain.py';
                if (!draft.settings.rawFolderPath) draft.settings.rawFolderPath = pd.defaultRawFolder || '00_RAW';
                if (!draft.settings.wikiFolderPath) draft.settings.wikiFolderPath = pd.defaultWikiFolder || '01_WIKI';
                if (draft.settings.apiKey === undefined) draft.settings.apiKey = '';

                const makeField = (label, value, placeholder, onInput) => {
                    sectionLabel(fieldsCol, label);
                    const inputEl = fieldsCol.createEl('input', { type: 'text', value: value || '', placeholder: placeholder || '' });
                    inputEl.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                        theme.primary + '; border-radius:8px; padding:6px; background:#FFFFFF;';
                    inputEl.addEventListener('input', () => onInput(inputEl.value));
                    return inputEl;
                };

                makeField('Script file name (.py)', draft.settings.scriptPath, 'gemini_brain.py',
                    v => { draft.settings.scriptPath = v; });
                makeField('Raw files folder (RAW)', draft.settings.rawFolderPath, '00_RAW',
                    v => { draft.settings.rawFolderPath = v; });
                makeField('Wiki output folder', draft.settings.wikiFolderPath, '01_WIKI',
                    v => { draft.settings.wikiFolderPath = v; });
                makeField('Gemini API Key (optional)', draft.settings.apiKey, 'Lascia vuoto per non modificarla',
                    v => { draft.settings.apiKey = v; });

                fieldsCol.createEl('div', {
                    text: 'These values do not immediately modify the .py file: use the "🔄 Sync .py" button on the widget (visible when resized beyond 1x1) to apply only the filled fields.'
                }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4; margin-top:4px;';

            } else if (draft.type === 'new-window') {
                fieldsCol.createEl('div', {
                    text: 'Creates an empty Window panel. The "Custom name" set in the right column will be the identifier you select in "Open File"/"Run Code"/"Search Bar" buttons to decide where to display files (e.g. Window_1, Window_2...).'
                }).style.cssText = 'color:#FFFFFF; font-size:12px; line-height:1.4;';
            }
        };

        const renderStyleColumn = () => {
            styleCol.empty();
            styleCol.style.display = 'flex';

            sectionLabel(styleCol, 'Choose display style');

            styleCol.createEl('div', { text: 'Custom name' }).style.cssText =
                'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:4px;';
            const nameInput = styleCol.createEl('input', { type: 'text', placeholder: 'Enter name...' });
            nameInput.style.cssText = 'width:100%; box-sizing:border-box; border:2px solid ' +
                theme.primary + '; border-radius:8px; padding:6px; background:' + theme.primary +
                '; color:#FFFFFF;';
            nameInput.value = draft.customName;
            nameInput.addEventListener('input', () => {
                draft.customName = nameInput.value;
                updatePreview();
                if (draft.type === 'open-file' || draft.type === 'run-code') renderFieldsColumn();
            });

            const row = styleCol.createDiv();
            row.style.cssText = 'display:flex; align-items:flex-start; gap:10px; margin-top:6px;';

            if (draft.type === 'gemini-brain') {
                row.style.display = 'none';
                styleCol.createEl('div', {
                    text: 'This widget\'s colors automatically follow the dashboard theme (⚙ icon in the status bar > Change dashboard bar color).'
                }).style.cssText = 'color:#FFFFFF; font-size:11px; line-height:1.4; margin-top:4px;';
            }

            const iconBox = row.createDiv();
            iconBox.createEl('div', { text: 'Custom icon' }).style.cssText =
                'color:#FFFFFF; font-weight:bold; font-size:11px; margin-bottom:4px;';
            const iconSwatch = iconBox.createDiv();
            Object.assign(iconSwatch.style, {
                width: '56px', height: '56px', borderRadius: '10px',
                backgroundColor: this.resolveTheme(draft.color).primary
            });

            const colorBox = row.createDiv();
            colorBox.createEl('div', { text: 'Choose color' }).style.cssText =
                'color:#FFFFFF; font-weight:bold; font-size:11px; margin-bottom:4px;';
            const dotsRow = colorBox.createDiv();
            dotsRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:6px; max-width:90px;';
            this.getAllColorOptions().forEach(c => {
                const dot = dotsRow.createDiv();
                Object.assign(dot.style, {
                    width: '20px', height: '20px', borderRadius: '50%',
                    backgroundColor: c.hex,
                    cursor: 'pointer',
                    border: draft.color === c.id ? '3px solid #000000' : '2px solid #FFFFFF'
                });
                dot.addEventListener('click', () => {
                    draft.color = c.id;
                    iconSwatch.style.backgroundColor = c.hex;
                    dotsRow.querySelectorAll('div').forEach(d => d.style.border = '2px solid #FFFFFF');
                    dot.style.border = '3px solid #000000';
                    updatePreview();
                });
            });

            styleCol.createEl('div', { text: 'Anteprima' }).style.cssText =
                'color:#FFFFFF; font-weight:bold; font-size:12px; margin-top:10px;';
            const previewBox = styleCol.createDiv();
            Object.assign(previewBox.style, {
                width: '90px', height: '90px', borderRadius: '18px',
                border: '3px solid #000000',
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', textAlign: 'center', padding: '4px',
                boxSizing: 'border-box'
            });

            const updatePreview = () => {
                const effectiveColorKey = draft.type === 'gemini-brain' ? this.state.activeTheme : draft.color;
                previewBox.style.backgroundColor = this.resolveTheme(effectiveColorKey).secondary;
                previewBox.empty();
                const typeDef = WIDGET_TYPES.find(t => t.id === draft.type);
                let iconChar = typeDef ? typeDef.icon : '❔';
                let labelText = draft.customName || (typeDef ? typeDef.label : '');
                if (draft.type === 'open-file') {
                    iconChar = this.getFileTypeIcon(draft.settings.fileType);
                    labelText = draft.customName ||
                        (FILE_TYPE_OPTIONS.find(f => f.id === draft.settings.fileType)?.label) || '';
                } else if (draft.type === 'run-code') {
                    iconChar = this.getCodeTypeGlyph(draft.settings.codeType);
                    labelText = draft.customName ||
                        (CODE_TYPE_OPTIONS.find(f => f.id === draft.settings.codeType)?.label) || '';
                }
                previewBox.createEl('span', { text: iconChar }).style.fontSize = '20px';
                previewBox.createEl('span', { text: labelText }).style.cssText =
                    'font-size:10px; margin-top:4px; line-height:1.1; word-break:break-word;';
            };
            updatePreview();
            this._updateFlyoutPreview = updatePreview;

            const confirmBtn = styleCol.createEl('button', { text: isEditMode ? 'Save Changes' : 'Add Widget' });
            confirmBtn.style.cssText = `margin-top:12px; background:#000000; color:#FFFFFF;
                border:none; border-radius:8px; padding:10px; font-weight:bold; cursor:pointer;`;
            confirmBtn.addEventListener('click', async () => {
                if (!draft.type) return;
                if (isEditMode) {
                    await this.commitWidgetEdit(existingConfig, draft);
                } else {
                    await this.commitNewWidget(draft);
                }
                this.closeFlyout();
            });
        };

        if (isEditMode) {
            const typeDef = WIDGET_TYPES.find(t => t.id === draft.type);
            const header = menuCol.createEl('div', { text: `Edit: ${typeDef ? typeDef.label : draft.type}` });
            header.style.cssText = 'color:#FFFFFF; font-weight:bold; font-size:13px;';
            renderFieldsColumn();
            renderStyleColumn();
        } else {
            const menuItems = {};
            WIDGET_TYPES.forEach(wt => {
                const item = menuCol.createEl('div', { text: `${wt.icon}  ${wt.label}` });
                Object.assign(item.style, {
                    color: '#FFFFFF',
                    fontWeight: 'bold',
                    fontSize: '13px',
                    cursor: 'pointer',
                    paddingBottom: '6px',
                    borderBottom: '2px solid rgba(255,255,255,0.6)'
                });
                item.addEventListener('click', () => {
                    draft.type = wt.id;
                    Object.values(menuItems).forEach(el => el.style.opacity = '0.65');
                    item.style.opacity = '1';
                    renderFieldsColumn();
                    renderStyleColumn();
                });
                menuItems[wt.id] = item;
            });
        }

        this._flyoutOutsideClick = (e) => {
            if (this.flyout && !this.flyout.contains(e.target)) {
                this.closeFlyout();
            }
        };
        setTimeout(() => document.addEventListener('mousedown', this._flyoutOutsideClick), 0);
    }

    styleChoiceButton(btn, theme, active) {
        Object.assign(btn.style, {
            background: active ? '#FFFFFF' : theme.primary,
            color: active ? theme.primary : '#FFFFFF',
            border: '2px solid #FFFFFF',
            borderRadius: '8px',
            padding: '6px 10px',
            fontSize: '12px',
            fontWeight: 'bold',
            cursor: 'pointer'
        });
    }

    closeFlyout() {
        if (this.flyout) {
            this.flyout.remove();
            this.flyout = null;
        }
        if (this._flyoutOutsideClick) {
            document.removeEventListener('mousedown', this._flyoutOutsideClick);
            this._flyoutOutsideClick = null;
        }
    }

    async commitNewWidget(draft) {
        const defaultSize = { w: 1, h: 1 };
        let customName = draft.customName;
        if (draft.type === 'new-window' && !customName) {
            const count = this.state.widgets.filter(w => w.type === 'new-window').length;
            customName = `Window_${count + 1}`;
        }
        if (draft.type === 'gemini-brain') {
            draft.color = this.state.activeTheme;
        }
        const newWidget = {
            id: `${draft.type}_${Date.now()}`,
            type: draft.type,
            bounds: { x: draft.x, y: draft.y, w: defaultSize.w, h: defaultSize.h },
            color: draft.color,
            customName: customName,
            customIcon: draft.customIcon,
            settings: draft.settings
        };
        this.state.widgets.push(newWidget);
        this.pushHistoryEntry(`Widget created: ${draft.type}${customName ? ` ("${customName}")` : ''}`);
        await this.saveConfigToVault();
        this.renderLayout();
    }

    async commitWidgetEdit(existingConfig, draft) {
        existingConfig.customName = draft.customName;
        existingConfig.customIcon = draft.customIcon;
        existingConfig.color = draft.type === 'gemini-brain' ? this.state.activeTheme : draft.color;
        existingConfig.settings = draft.settings;
        this.pushHistoryEntry(`Widget modificato: ${existingConfig.type}${existingConfig.customName ? ` ("${existingConfig.customName}")` : ''}`);
        await this.saveConfigToVault();
        this.renderLayout();
        new obsidian.Notice('Changes saved.');
    }

    // ======================================================================
    // PERSISTENZA (Dashboard_Config.md) + cronologia capped
    // ======================================================================
    pushHistoryEntry(message) {
        this._changeLog = this._changeLog || [];
        this._changeLog.unshift(`- [${new Date().toISOString()}] ${message}`);
        if (this._changeLog.length > MAX_HISTORY_ENTRIES) {
            this._changeLog = this._changeLog.slice(0, MAX_HISTORY_ENTRIES);
        }
    }

    async saveConfigToVault() {
        const fileName = 'Dashboard_Config.md';
        const jsonState = JSON.stringify(this.state, null, 2);
        const historyText = (this._changeLog && this._changeLog.length > 0)
            ? this._changeLog.join('\n')
            : '(no recent entries)';
        const fileContent = `---\n${jsonState}\n---\n\n# Dashboard Change Log (ultime ${this._changeLog?.length || 0})\n${historyText}`;
        const existingFile = this.app.vault.getAbstractFileByPath(fileName);
        if (existingFile instanceof obsidian.TFile) {
            await this.app.vault.modify(existingFile, fileContent);
        } else {
            await this.app.vault.create(fileName, fileContent);
        }
    }

    async loadConfigFromVault() {
        const fileName = 'Dashboard_Config.md';
        const existingFile = this.app.vault.getAbstractFileByPath(fileName);
        if (existingFile instanceof obsidian.TFile) {
            const content = await this.app.vault.read(existingFile);
            const yamlMatch = content.match(/^---\n([\s\S]*?)\n---/);
            if (yamlMatch) {
                try {
                    this.state = Object.assign(this.state, JSON.parse(yamlMatch[1]));
                } catch (e) {
                    console.error("Configuration parsing error", e);
                }
            }
            const historyMatch = content.match(/# Cronologia Modifiche Dashboard[^\n]*\n([\s\S]*)/);
            if (historyMatch) {
                this._changeLog = historyMatch[1]
                    .split('\n')
                    .filter(l => l.trim().startsWith('- ['))
                    .slice(0, MAX_HISTORY_ENTRIES);
            }
        }
    }
}

// ==========================================================================
// SCHEDA IMPOSTAZIONI NATIVA (Impostazioni > Plugin di terze parti > DashBoarder)
// ==========================================================================
class DashBoarderSettingTab extends obsidian.PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.createEl('h2', { text: 'DashBoarder Settings' });
        containerEl.createEl('p', {
            text: 'Values used as defaults when configuring a new widget. They do not affect existing dashboards.'
        });

        new obsidian.Setting(containerEl)
            .setName('Default template folder')
            .setDesc('Used as the initial value in the "File Opener Button" widget (Note type).')
            .addText(text => text
                .setValue(this.plugin.settings.defaultTemplateFolder)
                .onChange(async (value) => {
                    this.plugin.settings.defaultTemplateFolder = value;
                    await this.plugin.saveSettings();
                }));

        new obsidian.Setting(containerEl)
            .setName('Default RAW folder (Second Brain Gemini)')
            .addText(text => text
                .setValue(this.plugin.settings.defaultRawFolder)
                .onChange(async (value) => {
                    this.plugin.settings.defaultRawFolder = value;
                    await this.plugin.saveSettings();
                }));

        new obsidian.Setting(containerEl)
            .setName('Default WIKI folder (Second Brain Gemini)')
            .addText(text => text
                .setValue(this.plugin.settings.defaultWikiFolder)
                .onChange(async (value) => {
                    this.plugin.settings.defaultWikiFolder = value;
                    await this.plugin.saveSettings();
                }));

        new obsidian.Setting(containerEl)
            .setName('Default color theme for new dashboards')
            .addDropdown(drop => {
                THEME_ORDER.forEach(id => drop.addOption(id, id));
                drop.setValue(this.plugin.settings.defaultTheme);
                drop.onChange(async (value) => {
                    this.plugin.settings.defaultTheme = value;
                    await this.plugin.saveSettings();
                });
            });
    }
}

class DashBoarderPlugin extends obsidian.Plugin {
    async onload() {
        this.settings = Object.assign({}, DEFAULT_PLUGIN_SETTINGS, await this.loadData());
        this.addSettingTab(new DashBoarderSettingTab(this.app, this));

        this.registerView(
            VIEW_TYPE_DASHBOARD,
            (leaf) => new DashboardShellView(leaf, this)
        );
        this.addRibbonIcon('layout-grid', 'Apri DashBoarder Shell', () => {
            this.activateView();
        });
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }

    async activateView() {
        const { workspace } = this.app;
        let leaf = workspace.getLeavesOfType(VIEW_TYPE_DASHBOARD)[0];
        if (!leaf) {
            leaf = workspace.getLeaf(false);
            await leaf.setViewState({ type: VIEW_TYPE_DASHBOARD, active: true });
        }
        workspace.revealLeaf(leaf);
    }
}

module.exports = DashBoarderPlugin;
