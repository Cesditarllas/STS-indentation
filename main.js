var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// main.ts
var main_exports = {};
__export(main_exports, {
  default: () => StsIndentationPlugin
});
module.exports = __toCommonJS(main_exports);
var import_state = require("@codemirror/state");
var import_view = require("@codemirror/view");
var import_obsidian = require("obsidian");
var DEPTH_ATTRIBUTE = "data-sts-outline-depth";
var DEPTH_STYLE = "--sts-outline-depth";
var WIDGET_ATTRIBUTE = "data-sts-outline-widget";
var MOBILE_HEADING_ATTRIBUTE = "data-sts-mobile-heading-level";
var MOBILE_COLLAPSED_ATTRIBUTE = "data-sts-mobile-collapsed";
var EXTEND_STYLE = "--sts-outline-extend-after";
var EXTEND_BEFORE_STYLE = "--sts-outline-extend-before";
var X_OFFSET_STYLE = "--sts-outline-x-offset";
var SEPARATOR_ATTRIBUTE = "data-sts-outline-separator";
var LINE_WIDTH_STYLE = "--sts-outline-line-width";
var ENABLED_CLASS = "sts-indentation-enabled";
var GUIDE_CLASS = "sts-indentation-guides-enabled";
var COLORED_GUIDE_CLASS = "sts-indentation-colored-guides";
var FOLD_ARROW_CLASS = "sts-indentation-fold-arrows-enabled";
var COMPACT_LIST_CLASS = "sts-indentation-compact-lists";
var BLANK_ATTRIBUTE = "data-sts-outline-blank";
var HEADING_GUIDE_CLASS = "sts-heading-guide";
var HEADING_ATTRIBUTE = "data-sts-outline-heading";
var FOLD_COLOR_STYLE = "--sts-fold-color";
var FOLD_TOP_STYLE = "--sts-fold-top";
var FOLD_LINE_HEIGHT_STYLE = "--sts-fold-line-height";
var TABLE_WIDGET_SELECTOR = ".cm-table-widget";
var BORDER_STYLE = "--sts-outline-end-border";
var INDENT_STYLE = "--sts-outline-indent";
var MAX_GUIDES = 6;
var DEFAULT_SETTINGS = {
  enableIndentation: true,
  showGuides: true,
  colorGuidesByHeading: true,
  showFoldArrows: true,
  guideLineWidth: 1,
  compactLists: true,
  indentSpaces: 0
};
function loadSettings(data) {
  if (typeof data !== "object" || data === null) {
    return { ...DEFAULT_SETTINGS };
  }
  const saved = data;
  return {
    enableIndentation: typeof saved.enableIndentation === "boolean" ? saved.enableIndentation : DEFAULT_SETTINGS.enableIndentation,
    showGuides: typeof saved.showGuides === "boolean" ? saved.showGuides : DEFAULT_SETTINGS.showGuides,
    colorGuidesByHeading: typeof saved.colorGuidesByHeading === "boolean" ? saved.colorGuidesByHeading : DEFAULT_SETTINGS.colorGuidesByHeading,
    showFoldArrows: typeof saved.showFoldArrows === "boolean" ? saved.showFoldArrows : DEFAULT_SETTINGS.showFoldArrows,
    compactLists: typeof saved.compactLists === "boolean" ? saved.compactLists : DEFAULT_SETTINGS.compactLists,
    indentSpaces: typeof saved.indentSpaces === "number" && Number.isFinite(saved.indentSpaces) ? Math.min(24, Math.max(0, Math.round(saved.indentSpaces))) : DEFAULT_SETTINGS.indentSpaces,
    guideLineWidth: typeof saved.guideLineWidth === "number" && Number.isFinite(saved.guideLineWidth) ? Math.min(2, Math.max(0.1, saved.guideLineWidth)) : DEFAULT_SETTINGS.guideLineWidth
  };
}
function isHtmlElement(value) {
  const maybeElement = value;
  return value instanceof HTMLElement || typeof value === "object" && value !== null && "instanceOf" in value && typeof (maybeElement == null ? void 0 : maybeElement.instanceOf) === "function" && maybeElement.instanceOf(HTMLElement);
}
function headingLevel(text) {
  const match = text.match(/^\s{0,3}(#{1,6})(?:\s+|$)/);
  return match ? match[1].length : null;
}
function headingColor(level) {
  return `var(--h${level}-color, var(--text-muted, #6b8a9e))`;
}
function outlineAttributes(ancestors) {
  const attributes = {
    [DEPTH_ATTRIBUTE]: String(ancestors.length)
  };
  const styles = [`${DEPTH_STYLE}:${ancestors.length}`];
  for (let index = 0; index < MAX_GUIDES; index += 1) {
    const ancestor = ancestors[index];
    styles.push(
      `--sts-heading-guide-${index + 1}:${ancestor ? headingColor(ancestor.level) : "transparent"}`
    );
  }
  attributes.style = styles.join(";");
  return attributes;
}
var HeadingGuideWidget = class extends import_view.WidgetType {
  toDOM(view) {
    const guide = view.dom.ownerDocument.createElement("span");
    guide.className = HEADING_GUIDE_CLASS;
    guide.setAttribute("aria-hidden", "true");
    return guide;
  }
};
var headingGuideWidget = import_view.Decoration.widget({ widget: new HeadingGuideWidget(), side: 1 });
function buildEditorDecorations(view) {
  const builder = new import_state.RangeSetBuilder();
  const ancestors = [];
  let fenceMarker = null;
  let frontmatter = false;
  const lineDecorations = /* @__PURE__ */ new Map();
  for (let lineNumber = 1; lineNumber <= view.state.doc.lines; lineNumber += 1) {
    const line = view.state.doc.line(lineNumber);
    const trimmed = line.text.trimStart();
    let level = null;
    if (lineNumber === 1 && trimmed === "---") {
      frontmatter = true;
    } else if (frontmatter) {
      if (trimmed === "---" || trimmed === "...") {
        frontmatter = false;
      }
    } else {
      const fence = trimmed.match(/^(`{3,}|~{3,})/);
      if (fence) {
        const marker = fence[1][0];
        fenceMarker = fenceMarker === marker ? null : fenceMarker != null ? fenceMarker : marker;
      } else if (fenceMarker === null) {
        level = headingLevel(line.text);
      }
    }
    if (level !== null) {
      while (ancestors.length > 0 && ancestors[ancestors.length - 1].level >= level) {
        ancestors.pop();
      }
    }
    const blank = level === null && !frontmatter && fenceMarker === null && lineNumber > 1 && trimmed === "";
    const key = ancestors.map((ancestor) => ancestor.level).join("") + (level !== null ? "h" + level : blank ? "b" : "");
    let decoration = lineDecorations.get(key);
    if (!decoration) {
      const attributes = outlineAttributes(ancestors);
      if (level !== null) {
        attributes[HEADING_ATTRIBUTE] = String(level);
        attributes.style += ";" + FOLD_COLOR_STYLE + ":" + headingColor(level);
      }
      if (blank) attributes[BLANK_ATTRIBUTE] = "";
      decoration = import_view.Decoration.line({ attributes });
      lineDecorations.set(key, decoration);
    }
    builder.add(line.from, line.from, decoration);
    if (level !== null) {
      if (ancestors.length > 0) builder.add(line.from, line.from, headingGuideWidget);
      ancestors.push({ level });
    }
  }
  return builder.finish();
}
var headingOutlineEditorExtension = import_view.ViewPlugin.fromClass(
  class {
    constructor(view) {
      this.decorations = buildEditorDecorations(view);
    }
    update(update) {
      if (update.docChanged) {
        this.decorations = buildEditorDecorations(update.view);
      }
    }
  },
  {
    decorations: (value) => value.decorations
  }
);
var StsIndentationPlugin = class extends import_obsidian.Plugin {
  constructor() {
    super(...arguments);
    this.settings = DEFAULT_SETTINGS;
    this.readingObserver = null;
    this.readingFrame = null;
    this.editorObserver = null;
    this.editorFrame = null;
    this.documents = /* @__PURE__ */ new Set();
    this.tableLineObserver = null;
    this.tableResizeObserver = null;
    this.tableLineExtensions = /* @__PURE__ */ new Map();
    this.observedTables = /* @__PURE__ */ new Set();
  }
  getDocuments() {
    var _a;
    this.documents.add(document);
    this.documents.add(activeDocument);
    this.app.workspace.iterateAllLeaves((leaf) => {
      this.documents.add(leaf.view.containerEl.ownerDocument);
    });
    for (const doc of this.documents) {
      if ((_a = doc.defaultView) == null ? void 0 : _a.closed) this.documents.delete(doc);
    }
    return [...this.documents];
  }
  observeDocuments() {
    this.getDocuments().forEach((doc) => {
      var _a, _b;
      (_a = this.readingObserver) == null ? void 0 : _a.observe(doc.body, { childList: true, subtree: true });
      (_b = this.editorObserver) == null ? void 0 : _b.observe(doc.body, { childList: true, subtree: true });
    });
  }
  async onload() {
    this.settings = loadSettings(await this.loadData());
    this.applySettingClasses();
    this.addSettingTab(new StsIndentationSettingTab(this.app, this));
    this.registerEditorExtension(headingOutlineEditorExtension);
    this.registerEvent(this.app.workspace.on("window-open", (_win, win) => {
      this.documents.add(win.document);
      this.applySettingClasses();
      this.scheduleReadingViewUpdate();
      this.scheduleEditorWidgetUpdate();
    }));
    this.registerEvent(this.app.workspace.on("css-change", () => {
      this.applySettingClasses();
      this.scheduleReadingViewUpdate();
      this.scheduleEditorWidgetUpdate();
    }));
    this.registerMarkdownPostProcessor(() => {
      this.scheduleReadingViewUpdate();
    });
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.scheduleReadingViewUpdate();
        this.scheduleEditorWidgetUpdate();
      })
    );
    this.registerEvent(
      this.app.workspace.on("file-open", () => {
        this.scheduleReadingViewUpdate();
        this.scheduleEditorWidgetUpdate();
      })
    );
    this.registerEvent(
      this.app.workspace.on("editor-change", () => {
        this.scheduleEditorWidgetUpdate();
      })
    );
    this.readingObserver = new MutationObserver(() => {
      this.scheduleReadingViewUpdate();
    });
    this.readingObserver.observe(this.app.workspace.containerEl, {
      childList: true,
      subtree: true
    });
    this.register(() => {
      var _a;
      return (_a = this.readingObserver) == null ? void 0 : _a.disconnect();
    });
    this.tableLineObserver = new MutationObserver((records) => {
      for (const { target } of records) {
        if (!isHtmlElement(target)) continue;
        const expected = this.tableLineExtensions.get(target);
        if (expected && target.style.getPropertyValue(EXTEND_STYLE) !== expected) {
          target.style.setProperty(EXTEND_STYLE, expected);
        }
      }
    });
    this.tableResizeObserver = new ResizeObserver(() => this.updateEditorWidgets());
    this.register(() => {
      var _a;
      return (_a = this.tableLineObserver) == null ? void 0 : _a.disconnect();
    });
    this.register(() => {
      var _a;
      return (_a = this.tableResizeObserver) == null ? void 0 : _a.disconnect();
    });
    this.editorObserver = new MutationObserver((records) => {
      const tableChanged = records.some(
        ({ target, addedNodes, removedNodes }) => isHtmlElement(target) && target.closest(TABLE_WIDGET_SELECTOR) !== null || [...Array.from(addedNodes), ...Array.from(removedNodes)].some(
          (node) => isHtmlElement(node) && node.matches(TABLE_WIDGET_SELECTOR)
        )
      );
      if (tableChanged) this.updateEditorWidgets();
      else this.scheduleEditorWidgetUpdate();
    });
    this.editorObserver.observe(this.app.workspace.containerEl, {
      childList: true,
      subtree: true
    });
    this.register(() => {
      var _a;
      return (_a = this.editorObserver) == null ? void 0 : _a.disconnect();
    });
    this.observeDocuments();
    this.scheduleReadingViewUpdate();
    this.scheduleEditorWidgetUpdate();
  }
  onunload() {
    if (this.readingFrame !== null) {
      window.cancelAnimationFrame(this.readingFrame);
    }
    if (this.editorFrame !== null) {
      window.cancelAnimationFrame(this.editorFrame);
    }
    this.getDocuments().forEach((doc) => {
      doc.body.classList.remove(
        ENABLED_CLASS,
        GUIDE_CLASS,
        COLORED_GUIDE_CLASS,
        FOLD_ARROW_CLASS,
        COMPACT_LIST_CLASS
      );
      doc.body.style.removeProperty(LINE_WIDTH_STYLE);
      doc.body.style.removeProperty(INDENT_STYLE);
      doc.querySelectorAll(`[${DEPTH_ATTRIBUTE}]`).forEach((element) => {
        this.clearOutlineAttributes(element);
      });
    });
    this.documents.clear();
    this.tableLineExtensions.clear();
    this.observedTables.clear();
  }
  async updateSettings(settings) {
    this.settings = Object.assign({}, this.settings, settings);
    this.applySettingClasses();
    this.scheduleReadingViewUpdate();
    this.scheduleEditorWidgetUpdate();
    await this.saveData(this.settings);
  }
  applySettingClasses() {
    this.observeDocuments();
    this.getDocuments().forEach((doc) => {
      doc.body.classList.toggle(
        ENABLED_CLASS,
        this.settings.enableIndentation
      );
      doc.body.classList.toggle(
        GUIDE_CLASS,
        this.settings.enableIndentation && this.settings.showGuides
      );
      doc.body.classList.toggle(
        COLORED_GUIDE_CLASS,
        this.settings.colorGuidesByHeading
      );
      doc.body.classList.toggle(
        FOLD_ARROW_CLASS,
        this.settings.enableIndentation && this.settings.showFoldArrows
      );
      doc.body.classList.toggle(COMPACT_LIST_CLASS, this.settings.compactLists);
      this.applyIndentWidth(doc);
      doc.body.style.setProperty(
        LINE_WIDTH_STYLE,
        `${Math.min(2, Math.max(0.1, this.settings.guideLineWidth))}px`
      );
    });
  }
  applyIndentWidth(doc) {
    if (this.settings.indentSpaces === 0) {
      doc.body.style.removeProperty(INDENT_STYLE);
      return;
    }
    const win = doc.defaultView;
    const context = doc.createElement("canvas").getContext("2d");
    if (!win || !context) return;
    const body = win.getComputedStyle(doc.body);
    const note = doc.querySelector(".markdown-source-view .cm-content, .markdown-preview-sizer");
    const font = note ? win.getComputedStyle(note) : body;
    const size = body.getPropertyValue("--font-text-size").trim() || font.fontSize;
    context.font = size + " " + font.fontFamily;
    const width = context.measureText(" ").width * this.settings.indentSpaces;
    if (width > 0) doc.body.style.setProperty(INDENT_STYLE, width + "px");
  }
  scheduleReadingViewUpdate() {
    if (this.readingFrame !== null) {
      return;
    }
    this.readingFrame = window.requestAnimationFrame(() => {
      this.readingFrame = null;
      this.updateReadingViews();
    });
  }
  scheduleEditorWidgetUpdate() {
    if (this.editorFrame !== null) {
      return;
    }
    this.editorFrame = window.requestAnimationFrame(() => {
      this.editorFrame = null;
      this.updateEditorWidgets();
    });
  }
  updateEditorWidgets() {
    const extensions = /* @__PURE__ */ new Map();
    const tableLines = /* @__PURE__ */ new Set();
    const tables = /* @__PURE__ */ new Set();
    this.getDocuments().forEach((doc) => {
      const headingMetrics = Array.from(doc.querySelectorAll(
        `.cm-line[${HEADING_ATTRIBUTE}]`
      ), (line) => {
        var _a;
        return {
          guide: line.querySelector(":scope > ." + HEADING_GUIDE_CLASS),
          arrow: line.querySelector(".cm-fold-indicator"),
          style: (_a = doc.defaultView) == null ? void 0 : _a.getComputedStyle(line)
        };
      }).map(({ guide, arrow, style }) => ({
        guide,
        arrow,
        border: style == null ? void 0 : style.borderBlockEndWidth,
        padding: style == null ? void 0 : style.paddingBlockStart
      }));
      for (const { guide, arrow, border, padding } of headingMetrics) {
        if (border) guide == null ? void 0 : guide.style.setProperty(BORDER_STYLE, border);
        if (padding) arrow == null ? void 0 : arrow.style.setProperty(FOLD_TOP_STYLE, padding);
      }
      doc.querySelectorAll(".markdown-source-view.mod-cm6 .cm-content").forEach((container) => {
        container.querySelectorAll(
          ".cm-embed-block, .image-embed, .internal-embed.image-embed"
        ).forEach((widget) => {
          var _a, _b;
          const block = (_a = widget.closest(".cm-embed-block")) != null ? _a : widget;
          if (block.matches(`.cm-line[${DEPTH_ATTRIBUTE}]`)) {
            return;
          }
          const line = this.findWidgetSourceLine(block);
          if (line === null) {
            return;
          }
          this.copyOutlineAttributes(line, block);
          block.setAttribute(WIDGET_ATTRIBUTE, "true");
          if (block.matches(TABLE_WIDGET_SELECTOR)) {
            tableLines.add(line);
            tables.add(block);
          }
          const lineRect = line.getBoundingClientRect();
          const blockRect = block.getBoundingClientRect();
          const extension = Math.max(0, blockRect.bottom - lineRect.bottom);
          extensions.set(line, Math.max((_b = extensions.get(line)) != null ? _b : 0, extension));
        });
      });
      doc.querySelectorAll(`.cm-line[${DEPTH_ATTRIBUTE}]`).forEach((line) => {
        const extension = extensions.get(line);
        if (extension === void 0) {
          line.style.removeProperty(EXTEND_STYLE);
        } else {
          const value = extension + "px";
          if (line.style.getPropertyValue(EXTEND_STYLE) !== value) {
            line.style.setProperty(EXTEND_STYLE, value);
          }
        }
      });
    });
    this.observeTableGuides(tables, tableLines, extensions);
  }
  observeTableGuides(tables, lines, extensions) {
    var _a, _b, _c, _d;
    for (const table of this.observedTables) {
      if (!tables.has(table)) (_a = this.tableResizeObserver) == null ? void 0 : _a.unobserve(table);
    }
    for (const table of tables) {
      if (!this.observedTables.has(table)) (_b = this.tableResizeObserver) == null ? void 0 : _b.observe(table);
    }
    this.observedTables = tables;
    if (lines.size !== this.tableLineExtensions.size || [...lines].some((line) => !this.tableLineExtensions.has(line))) {
      (_c = this.tableLineObserver) == null ? void 0 : _c.disconnect();
      for (const line of lines) {
        (_d = this.tableLineObserver) == null ? void 0 : _d.observe(line, { attributes: true, attributeFilter: ["style"] });
      }
    }
    this.tableLineExtensions = new Map(
      Array.from(lines, (line) => {
        var _a2;
        return [line, ((_a2 = extensions.get(line)) != null ? _a2 : 0) + "px"];
      })
    );
  }
  findWidgetSourceLine(widget) {
    const parentLine = widget.closest(`.cm-line[${DEPTH_ATTRIBUTE}]`);
    if (parentLine !== null) {
      return parentLine;
    }
    let sibling = widget.previousElementSibling;
    while (sibling !== null) {
      if (sibling.instanceOf(HTMLElement) && sibling.matches(`.cm-line[${DEPTH_ATTRIBUTE}]`)) {
        return sibling;
      }
      sibling = sibling.previousElementSibling;
    }
    return null;
  }
  copyOutlineAttributes(source, target) {
    const depth = source.getAttribute(DEPTH_ATTRIBUTE);
    if (depth === null) {
      return;
    }
    target.setAttribute(DEPTH_ATTRIBUTE, depth);
    target.style.setProperty(DEPTH_STYLE, depth);
    for (let index = 1; index <= MAX_GUIDES; index += 1) {
      target.style.setProperty(
        `--sts-heading-guide-${index}`,
        source.style.getPropertyValue(`--sts-heading-guide-${index}`) || "transparent"
      );
    }
  }
  updateReadingViews() {
    const rendererBlocks = this.getReadingRendererBlocks();
    this.getDocuments().forEach((doc) => doc.querySelectorAll(".markdown-preview-view .markdown-preview-sizer").forEach((container) => {
      var _a;
      this.updateReadingBlocks(
        (_a = rendererBlocks.get(container)) != null ? _a : this.getReadingBlocks(container),
        container
      );
    }));
  }
  getReadingRendererBlocks() {
    const rendererBlocks = /* @__PURE__ */ new Map();
    this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => {
      var _a, _b, _c, _d, _e;
      const renderer = (_b = (_a = leaf.view.modes) == null ? void 0 : _a.preview) == null ? void 0 : _b.renderer;
      const sectionElements = (_d = (_c = renderer == null ? void 0 : renderer.sections) == null ? void 0 : _c.map((section) => section.el).filter(isHtmlElement)) != null ? _d : [];
      const container = (_e = sectionElements.find((section) => section.isConnected)) == null ? void 0 : _e.closest(".markdown-preview-sizer");
      if (container) {
        rendererBlocks.set(container, this.getReadingBlocksFromSections(sectionElements));
      }
    });
    return rendererBlocks;
  }
  updateReadingBlocks(blocks, container) {
    var _a;
    const ancestors = [];
    const headings = /* @__PURE__ */ new Map();
    blocks.forEach((element) => {
      const heading = this.readingHeading(element);
      const level = heading === null ? null : Number.parseInt(heading.tagName[1], 10);
      if (level !== null) {
        while (ancestors.length > 0 && ancestors[ancestors.length - 1].level >= level) {
          ancestors.pop();
        }
      }
      this.setOutlineAttributes(element, ancestors);
      if (level !== null) {
        element.setAttribute(HEADING_ATTRIBUTE, String(level));
        element.style.setProperty(FOLD_COLOR_STYLE, headingColor(level));
        if (ancestors.length > 0 && !element.querySelector(":scope > ." + HEADING_GUIDE_CLASS)) {
          const guide = element.ownerDocument.createElement("span");
          guide.className = HEADING_GUIDE_CLASS;
          guide.setAttribute("aria-hidden", "true");
          element.prepend(guide);
        }
        ancestors.push({ level });
      }
      element.toggleAttribute(SEPARATOR_ATTRIBUTE, this.isReadingSeparator(element));
      this.updateMobileFoldArrow(container, element, level);
      if (heading) headings.set(element, heading);
    });
    this.applyMobileCollapsedSections(blocks);
    const visibleBlocks = blocks.filter((block) => block.isConnected && block.getClientRects().length > 0).map((block) => {
      var _a2, _b;
      const rect = block.getBoundingClientRect();
      const win = (_a2 = block.ownerDocument) == null ? void 0 : _a2.defaultView;
      const heading = headings.get(block);
      const nativeArrow = heading == null ? void 0 : heading.querySelector(".heading-collapse-indicator");
      const mobileArrow = block.querySelector(":scope > .sts-mobile-fold-indicator");
      const headingStyle = heading && (win == null ? void 0 : win.getComputedStyle(heading));
      const padding = Number.parseFloat((_b = headingStyle == null ? void 0 : headingStyle.paddingBlockStart) != null ? _b : "") || 0;
      const foldTop = mobileArrow && heading ? heading.getBoundingClientRect().top - rect.top + padding : padding;
      return {
        block,
        rect,
        foldTop,
        arrow: nativeArrow != null ? nativeArrow : mobileArrow,
        lineHeight: headingStyle == null ? void 0 : headingStyle.lineHeight,
        separator: block.hasAttribute(SEPARATOR_ATTRIBUTE),
        border: heading ? win == null ? void 0 : win.getComputedStyle(block).borderBlockEndWidth : void 0
      };
    });
    const baseLeft = (_a = visibleBlocks[0]) == null ? void 0 : _a.rect.left;
    if (baseLeft === void 0) return;
    let previousBottom;
    for (const { block, rect, separator, border, arrow, foldTop, lineHeight } of visibleBlocks) {
      const gap = previousBottom === void 0 ? 0 : Math.max(0, rect.top - previousBottom);
      block.style.setProperty(X_OFFSET_STYLE, rect.left - baseLeft + "px");
      if (gap > 0) block.style.setProperty(EXTEND_BEFORE_STYLE, gap + "px");
      else block.style.removeProperty(EXTEND_BEFORE_STYLE);
      if (border) block.style.setProperty(BORDER_STYLE, border);
      if (arrow) {
        arrow.style.setProperty(FOLD_TOP_STYLE, foldTop + "px");
        if (lineHeight && lineHeight !== "normal") {
          arrow.style.setProperty(FOLD_LINE_HEIGHT_STYLE, lineHeight);
        }
      }
      if (!separator) previousBottom = rect.bottom;
    }
  }
  isReadingSeparator(element) {
    return element.matches("hr, .el-hr") || element.querySelector(":scope > hr") !== null;
  }
  updateMobileFoldArrow(container, element, level) {
    if (!import_obsidian.Platform.isMobile || level === null) {
      return;
    }
    element.setAttribute(MOBILE_HEADING_ATTRIBUTE, String(level));
    if (element.querySelector(".heading-collapse-indicator") !== null) {
      return;
    }
    let arrow = element.querySelector(
      ":scope > .sts-mobile-fold-indicator"
    );
    if (arrow !== null) {
      return;
    }
    arrow = element.ownerDocument.createElement("button");
    arrow.type = "button";
    arrow.className = "sts-mobile-fold-indicator";
    arrow.setAttribute("aria-label", "\u6298\u53E0\u6807\u9898");
    (0, import_obsidian.setIcon)(arrow, "chevron-down");
    arrow.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const collapsed = element.getAttribute(MOBILE_COLLAPSED_ATTRIBUTE) === "true";
      element.setAttribute(MOBILE_COLLAPSED_ATTRIBUTE, String(!collapsed));
      arrow == null ? void 0 : arrow.setAttribute(
        "aria-label",
        collapsed ? "\u6298\u53E0\u6807\u9898" : "\u5C55\u5F00\u6807\u9898"
      );
      this.applyMobileCollapsedSections(this.getReadingBlocks(container));
      this.scheduleReadingViewUpdate();
    });
    element.prepend(arrow);
  }
  applyMobileCollapsedSections(blocks) {
    if (!import_obsidian.Platform.isMobile) {
      return;
    }
    if (!this.settings.enableIndentation || !this.settings.showFoldArrows) {
      blocks.forEach((element) => {
        element.classList.remove("sts-mobile-section-hidden");
      });
      return;
    }
    const collapsedLevels = [];
    blocks.forEach((element) => {
      const levelValue = element.getAttribute(MOBILE_HEADING_ATTRIBUTE);
      const level = levelValue === null ? null : Number.parseInt(levelValue, 10);
      if (level !== null) {
        while (collapsedLevels.length > 0 && collapsedLevels[collapsedLevels.length - 1] >= level) {
          collapsedLevels.pop();
        }
      }
      element.classList.toggle(
        "sts-mobile-section-hidden",
        collapsedLevels.length > 0
      );
      if (level !== null && element.getAttribute(MOBILE_COLLAPSED_ATTRIBUTE) === "true") {
        collapsedLevels.push(level);
      }
    });
  }
  getReadingBlocks(container) {
    const sections = Array.from(
      container.querySelectorAll(".markdown-preview-section")
    );
    if (sections.length > 0) {
      return this.getReadingBlocksFromSections(sections);
    }
    return Array.from(container.children).filter(
      (child) => this.isReadingBlock(child)
    );
  }
  getReadingBlocksFromSections(sections) {
    const blocks = [];
    sections.forEach((section) => {
      if (section.closest(".markdown-embed") !== null) {
        return;
      }
      const roots = section.classList.contains("markdown-preview-section") ? [section] : Array.from(section.querySelectorAll(".markdown-preview-section"));
      if (roots.length === 0) {
        if (this.isReadingBlock(section)) {
          blocks.push(section);
        }
        return;
      }
      roots.forEach((root) => {
        Array.from(root.children).forEach((child) => {
          if (this.isReadingBlock(child)) {
            blocks.push(child);
          }
        });
      });
    });
    return blocks;
  }
  isReadingBlock(element) {
    return isHtmlElement(element) && !element.classList.contains("mod-header") && !element.classList.contains("markdown-preview-pusher");
  }
  readingHeading(element) {
    return element.matches("h1,h2,h3,h4,h5,h6") ? element : element.querySelector(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6");
  }
  setOutlineAttributes(element, ancestors) {
    element.setAttribute(DEPTH_ATTRIBUTE, String(ancestors.length));
    element.style.setProperty(DEPTH_STYLE, String(ancestors.length));
    for (let index = 0; index < MAX_GUIDES; index += 1) {
      const ancestor = ancestors[index];
      element.style.setProperty(
        `--sts-heading-guide-${index + 1}`,
        ancestor ? headingColor(ancestor.level) : "transparent"
      );
    }
  }
  clearOutlineAttributes(element) {
    var _a, _b;
    element.removeAttribute(DEPTH_ATTRIBUTE);
    element.removeAttribute(WIDGET_ATTRIBUTE);
    element.removeAttribute(SEPARATOR_ATTRIBUTE);
    element.removeAttribute(HEADING_ATTRIBUTE);
    element.removeAttribute(BLANK_ATTRIBUTE);
    element.style.removeProperty(BORDER_STYLE);
    element.style.removeProperty(FOLD_COLOR_STYLE);
    const arrow = element.querySelector(".heading-collapse-indicator, .cm-fold-indicator");
    arrow == null ? void 0 : arrow.style.removeProperty(FOLD_TOP_STYLE);
    arrow == null ? void 0 : arrow.style.removeProperty(FOLD_LINE_HEIGHT_STYLE);
    (_a = element.querySelector(":scope > ." + HEADING_GUIDE_CLASS)) == null ? void 0 : _a.remove();
    (_b = element.querySelector(":scope > .sts-mobile-fold-indicator")) == null ? void 0 : _b.remove();
    element.classList.remove("sts-mobile-section-hidden");
    element.removeAttribute(MOBILE_HEADING_ATTRIBUTE);
    element.removeAttribute(MOBILE_COLLAPSED_ATTRIBUTE);
    element.style.removeProperty(DEPTH_STYLE);
    element.style.removeProperty(EXTEND_STYLE);
    element.style.removeProperty(EXTEND_BEFORE_STYLE);
    element.style.removeProperty(X_OFFSET_STYLE);
    for (let index = 1; index <= MAX_GUIDES; index += 1) {
      element.style.removeProperty(`--sts-heading-guide-${index}`);
    }
  }
};
var StsIndentationSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian.Setting(containerEl).setName("\u542F\u7528\u7F29\u8FDB").setDesc("\u63A7\u5236 STS-indentation \u7684\u7F29\u8FDB\u3001\u5C42\u7EA7\u7EBF\u548C\u66FF\u4EE3\u6298\u53E0\u7BAD\u5934\u3002").addToggle((toggle) => {
      toggle.setValue(this.plugin.settings.enableIndentation).onChange(async (value) => {
        await this.plugin.updateSettings({ enableIndentation: value });
      });
    });
    new import_obsidian.Setting(containerEl).setName("\u6536\u8D77\u5217\u8868\u548C\u8868\u683C\u524D\u7684\u7A7A\u884C").setDesc("\u5728\u5B9E\u65F6\u9884\u89C8\u548C\u6E90\u7801\u6A21\u5F0F\u4E2D\u6536\u8D77\u7D27\u90BB\u5217\u8868\u6216\u8868\u683C\u7684\u4E00\u4E2A\u7A7A\u884C\u3002\u5149\u6807\u79FB\u5165\u65F6\uFF0C\u8868\u683C\u524D\u7684\u7A7A\u884C\u4FDD\u6301\u6536\u8D77\uFF0C\u5217\u8868\u524D\u7684\u7A7A\u884C\u4F1A\u5C55\u5F00\u3002").addToggle((toggle) => toggle.setValue(this.plugin.settings.compactLists).onChange(async (value) => this.plugin.updateSettings({ compactLists: value })));
    new import_obsidian.Setting(containerEl).setName("\u6BCF\u7EA7\u7F29\u8FDB\u5BBD\u5EA6\uFF08\u7A7A\u683C\u6570\uFF09").setDesc("\u4EE5\u6B63\u6587\u7684\u7A7A\u683C\u5BBD\u5EA6\u4E3A\u5355\u4F4D\u30020 \u4F7F\u7528\u9ED8\u8BA4\u5BBD\u5EA6\u3002").addSlider((slider) => slider.setLimits(0, 24, 1).setDynamicTooltip().setValue(this.plugin.settings.indentSpaces).onChange(async (value) => this.plugin.updateSettings({ indentSpaces: value })));
    new import_obsidian.Setting(containerEl).setName("\u663E\u793A\u5C42\u7EA7\u7EBF").setDesc("\u5728\u6807\u9898\u7236\u5B50\u5C42\u7EA7\u4E4B\u95F4\u663E\u793A\u5782\u76F4\u5F15\u5BFC\u7EBF\u3002").addToggle((toggle) => {
      toggle.setValue(this.plugin.settings.showGuides).onChange(async (value) => {
        await this.plugin.updateSettings({ showGuides: value });
      });
    });
    new import_obsidian.Setting(containerEl).setName("\u663E\u793A\u6298\u53E0\u7BAD\u5934").setDesc("\u5728\u6807\u9898\u5DE6\u4FA7\u59CB\u7EC8\u663E\u793A\u6298\u53E0\u7BAD\u5934\uFF0C\u4E0E\u5C42\u7EA7\u7EBF\u7559\u51FA\u95F4\u8DDD\u3002").addToggle((toggle) => {
      toggle.setValue(this.plugin.settings.showFoldArrows).onChange(async (value) => {
        await this.plugin.updateSettings({ showFoldArrows: value });
      });
    });
    new import_obsidian.Setting(containerEl).setName("\u5C42\u7EA7\u7EBF\u548C\u6298\u53E0\u7BAD\u5934\u989C\u8272\u8DDF\u968F\u6807\u9898").setDesc("\u6BCF\u6761\u5C42\u7EA7\u7EBF\u548C\u6298\u53E0\u7BAD\u5934\u4F7F\u7528\u5BF9\u5E94\u6807\u9898\u7684\u4E3B\u9898\u989C\u8272\u3002\u5173\u95ED\u540E\u7EDF\u4E00\u4F7F\u7528\u4E3B\u9898\u7684\u7F29\u8FDB\u7EBF\u989C\u8272\u3002").addToggle((toggle) => {
      toggle.setValue(this.plugin.settings.colorGuidesByHeading).onChange(async (value) => {
        await this.plugin.updateSettings({ colorGuidesByHeading: value });
      });
    });
    new import_obsidian.Setting(containerEl).setName("\u5C42\u7EA7\u7EBF\u7C97\u7EC6").setDesc("\u8C03\u6574\u5C42\u7EA7\u7EBF\u5BBD\u5EA6\u548C\u6298\u53E0\u7BAD\u5934\u7684\u7B14\u753B\u7C97\u7EC6\uFF0C\u5C42\u7EA7\u7EBF\u8303\u56F4\u4E3A 0.1\u20132.0 px\u3002").addSlider((slider) => {
      slider.setLimits(0.1, 2, 0.1).setValue(this.plugin.settings.guideLineWidth).onChange(async (value) => {
        await this.plugin.updateSettings({ guideLineWidth: value });
      });
    });
  }
};
