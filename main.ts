import { RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType
} from "@codemirror/view";
import { App, Platform, Plugin, PluginSettingTab, Setting, setIcon } from "obsidian";

const DEPTH_ATTRIBUTE = "data-sts-outline-depth";
const DEPTH_STYLE = "--sts-outline-depth";
const WIDGET_ATTRIBUTE = "data-sts-outline-widget";
const MOBILE_HEADING_ATTRIBUTE = "data-sts-mobile-heading-level";
const MOBILE_COLLAPSED_ATTRIBUTE = "data-sts-mobile-collapsed";
const EXTEND_STYLE = "--sts-outline-extend-after";
const EXTEND_BEFORE_STYLE = "--sts-outline-extend-before";
const X_OFFSET_STYLE = "--sts-outline-x-offset";
const SEPARATOR_ATTRIBUTE = "data-sts-outline-separator";
const LINE_WIDTH_STYLE = "--sts-outline-line-width";
const ENABLED_CLASS = "sts-indentation-enabled";
const GUIDE_CLASS = "sts-indentation-guides-enabled";
const COLORED_GUIDE_CLASS = "sts-indentation-colored-guides";
const FOLD_ARROW_CLASS = "sts-indentation-fold-arrows-enabled";
const COMPACT_LIST_CLASS = "sts-indentation-compact-lists";
const BLANK_ATTRIBUTE = "data-sts-outline-blank";
const HEADING_GUIDE_CLASS = "sts-heading-guide";
const HEADING_ATTRIBUTE = "data-sts-outline-heading";
const FOLD_COLOR_STYLE = "--sts-fold-color";
const FOLD_TOP_STYLE = "--sts-fold-top";
const FOLD_LINE_HEIGHT_STYLE = "--sts-fold-line-height";
const TABLE_WIDGET_SELECTOR = ".cm-table-widget";
const BORDER_STYLE = "--sts-outline-end-border";
const INDENT_STYLE = "--sts-outline-indent";
const MAX_GUIDES = 6;

interface StsIndentationSettings {
  enableIndentation: boolean;
  showGuides: boolean;
  colorGuidesByHeading: boolean;
  showFoldArrows: boolean;
  guideLineWidth: number;
  compactLists: boolean;
  indentSpaces: number;
}

const DEFAULT_SETTINGS: StsIndentationSettings = {
  enableIndentation: true,
  showGuides: true,
  colorGuidesByHeading: true,
  showFoldArrows: true,
  guideLineWidth: 1,
  compactLists: true,
  indentSpaces: 0
};

function loadSettings(data: unknown): StsIndentationSettings {
  if (typeof data !== "object" || data === null) {
    return { ...DEFAULT_SETTINGS };
  }

  const saved = data as Partial<Record<keyof StsIndentationSettings, unknown>>;
  return {
    enableIndentation:
      typeof saved.enableIndentation === "boolean"
        ? saved.enableIndentation
        : DEFAULT_SETTINGS.enableIndentation,
    showGuides:
      typeof saved.showGuides === "boolean"
        ? saved.showGuides
        : DEFAULT_SETTINGS.showGuides,
    colorGuidesByHeading:
      typeof saved.colorGuidesByHeading === "boolean"
        ? saved.colorGuidesByHeading
        : DEFAULT_SETTINGS.colorGuidesByHeading,
    showFoldArrows:
      typeof saved.showFoldArrows === "boolean"
        ? saved.showFoldArrows
        : DEFAULT_SETTINGS.showFoldArrows,
    compactLists:
      typeof saved.compactLists === "boolean"
        ? saved.compactLists
        : DEFAULT_SETTINGS.compactLists,
    indentSpaces:
      typeof saved.indentSpaces === "number" && Number.isFinite(saved.indentSpaces)
        ? Math.min(24, Math.max(0, Math.round(saved.indentSpaces)))
        : DEFAULT_SETTINGS.indentSpaces,
    guideLineWidth:
      typeof saved.guideLineWidth === "number" && Number.isFinite(saved.guideLineWidth)
        ? Math.min(2, Math.max(0.1, saved.guideLineWidth))
        : DEFAULT_SETTINGS.guideLineWidth
  };
}

interface HeadingAncestor {
  level: number;
}

interface RenderedSectionLike {
  el?: unknown;
}

interface MarkdownViewLike {
  modes?: {
    preview?: {
      renderer?: {
        sections?: RenderedSectionLike[];
      };
    };
  };
}

function isHtmlElement(value: unknown): value is HTMLElement {
  const maybeElement = value as { instanceOf?: unknown } | null;

  return value instanceof HTMLElement ||
    (
      typeof value === "object" &&
      value !== null &&
      "instanceOf" in value &&
      typeof maybeElement?.instanceOf === "function" &&
      maybeElement.instanceOf(HTMLElement)
    );
}

function headingLevel(text: string): number | null {
  const match = text.match(/^\s{0,3}(#{1,6})(?:\s+|$)/);
  return match ? match[1].length : null;
}

function headingColor(level: number): string {
  return `var(--h${level}-color, var(--text-muted, #6b8a9e))`;
}

function outlineAttributes(ancestors: HeadingAncestor[]): Record<string, string> {
  const attributes: Record<string, string> = {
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

class HeadingGuideWidget extends WidgetType {
  toDOM(view: EditorView): HTMLElement {
    const guide = view.dom.ownerDocument.createElement("span");
    guide.className = HEADING_GUIDE_CLASS;
    guide.setAttribute("aria-hidden", "true");
    return guide;
  }
}

const headingGuideWidget = Decoration.widget({ widget: new HeadingGuideWidget(), side: 1 });

function buildEditorDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const ancestors: HeadingAncestor[] = [];
  let fenceMarker: "`" | "~" | null = null;
  let frontmatter = false;
  const lineDecorations = new Map<string, Decoration>();

  for (let lineNumber = 1; lineNumber <= view.state.doc.lines; lineNumber += 1) {
    const line = view.state.doc.line(lineNumber);
    const trimmed = line.text.trimStart();
    let level: number | null = null;

    if (lineNumber === 1 && trimmed === "---") {
      frontmatter = true;
    } else if (frontmatter) {
      if (trimmed === "---" || trimmed === "...") {
        frontmatter = false;
      }
    } else {
      const fence = trimmed.match(/^(`{3,}|~{3,})/);
      if (fence) {
        const marker = fence[1][0] as "`" | "~";
        fenceMarker = fenceMarker === marker ? null : fenceMarker ?? marker;
      } else if (fenceMarker === null) {
        level = headingLevel(line.text);
      }
    }

    if (level !== null) {
      while (
        ancestors.length > 0 &&
        ancestors[ancestors.length - 1].level >= level
      ) {
        ancestors.pop();
      }

    }

    const blank = level === null && !frontmatter && fenceMarker === null &&
      lineNumber > 1 && trimmed === "";
    const key = ancestors.map(ancestor => ancestor.level).join("") +
      (level !== null ? "h" + level : blank ? "b" : "");
    let decoration = lineDecorations.get(key);
    if (!decoration) {
      const attributes = outlineAttributes(ancestors);
      if (level !== null) {
        attributes[HEADING_ATTRIBUTE] = String(level);
        attributes.style += ";" + FOLD_COLOR_STYLE + ":" + headingColor(level);
      }
      if (blank) attributes[BLANK_ATTRIBUTE] = "";
      decoration = Decoration.line({ attributes });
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

const headingOutlineEditorExtension = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildEditorDecorations(view);
    }

    update(update: ViewUpdate): void {
      if (update.docChanged) {
        this.decorations = buildEditorDecorations(update.view);
      }
    }
  },
  {
    decorations: value => value.decorations
  }
);

export default class StsIndentationPlugin extends Plugin {
  settings: StsIndentationSettings = DEFAULT_SETTINGS;
  private readingObserver: MutationObserver | null = null;
  private readingFrame: number | null = null;
  private editorObserver: MutationObserver | null = null;
  private editorFrame: number | null = null;
  private documents = new Set<Document>();
  private tableLineObserver: MutationObserver | null = null;
  private tableResizeObserver: ResizeObserver | null = null;
  private tableLineExtensions = new Map<HTMLElement, string>();
  private observedTables = new Set<HTMLElement>();

  private getDocuments(): Document[] {
    this.documents.add(document);
    this.documents.add(activeDocument);
    this.app.workspace.iterateAllLeaves(leaf => {
      this.documents.add(leaf.view.containerEl.ownerDocument);
    });
    for (const doc of this.documents) {
      if (doc.defaultView?.closed) this.documents.delete(doc);
    }
    return [...this.documents];
  }

  private observeDocuments(): void {
    this.getDocuments().forEach(doc => {
      this.readingObserver?.observe(doc.body, { childList: true, subtree: true });
      this.editorObserver?.observe(doc.body, { childList: true, subtree: true });
    });
  }

  async onload(): Promise<void> {
    this.settings = loadSettings(await this.loadData() as unknown);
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
    this.register(() => this.readingObserver?.disconnect());

    this.tableLineObserver = new MutationObserver(records => {
      for (const { target } of records) {
        if (!isHtmlElement(target)) continue;
        const expected = this.tableLineExtensions.get(target);
        if (expected && target.style.getPropertyValue(EXTEND_STYLE) !== expected) {
          target.style.setProperty(EXTEND_STYLE, expected);
        }
      }
    });
    this.tableResizeObserver = new ResizeObserver(() => this.updateEditorWidgets());
    this.register(() => this.tableLineObserver?.disconnect());
    this.register(() => this.tableResizeObserver?.disconnect());

    this.editorObserver = new MutationObserver(records => {
      const tableChanged = records.some(({ target, addedNodes, removedNodes }) =>
        (isHtmlElement(target) && target.closest(TABLE_WIDGET_SELECTOR) !== null) ||
        [...Array.from(addedNodes), ...Array.from(removedNodes)].some(node =>
          isHtmlElement(node) && node.matches(TABLE_WIDGET_SELECTOR)
        )
      );

      if (tableChanged) this.updateEditorWidgets();
      else this.scheduleEditorWidgetUpdate();
    });
    this.editorObserver.observe(this.app.workspace.containerEl, {
      childList: true,
      subtree: true
    });
    this.register(() => this.editorObserver?.disconnect());
    this.observeDocuments();

    this.scheduleReadingViewUpdate();
    this.scheduleEditorWidgetUpdate();
  }

  onunload(): void {
    if (this.readingFrame !== null) {
      window.cancelAnimationFrame(this.readingFrame);
    }
    if (this.editorFrame !== null) {
      window.cancelAnimationFrame(this.editorFrame);
    }

    this.getDocuments().forEach(doc => {
      doc.body.classList.remove(
        ENABLED_CLASS,
        GUIDE_CLASS,
        COLORED_GUIDE_CLASS,
        FOLD_ARROW_CLASS,
        COMPACT_LIST_CLASS
      );
      doc.body.style.removeProperty(LINE_WIDTH_STYLE);
      doc.body.style.removeProperty(INDENT_STYLE);
      doc.querySelectorAll<HTMLElement>(`[${DEPTH_ATTRIBUTE}]`).forEach(element => {
        this.clearOutlineAttributes(element);
      });
    });
    this.documents.clear();
    this.tableLineExtensions.clear();
    this.observedTables.clear();
  }

  async updateSettings(settings: Partial<StsIndentationSettings>): Promise<void> {
    this.settings = Object.assign({}, this.settings, settings);
    this.applySettingClasses();
    this.scheduleReadingViewUpdate();
    this.scheduleEditorWidgetUpdate();
    await this.saveData(this.settings);
  }

  private applySettingClasses(): void {
    this.observeDocuments();
    this.getDocuments().forEach(doc => {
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

  private applyIndentWidth(doc: Document): void {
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

  private scheduleReadingViewUpdate(): void {
    if (this.readingFrame !== null) {
      return;
    }

    this.readingFrame = window.requestAnimationFrame(() => {
      this.readingFrame = null;
      this.updateReadingViews();
    });
  }

  private scheduleEditorWidgetUpdate(): void {
    if (this.editorFrame !== null) {
      return;
    }

    this.editorFrame = window.requestAnimationFrame(() => {
      this.editorFrame = null;
      this.updateEditorWidgets();
    });
  }

  private updateEditorWidgets(): void {
    const extensions = new Map<HTMLElement, number>();
    const tableLines = new Set<HTMLElement>();
    const tables = new Set<HTMLElement>();
    this.getDocuments().forEach(doc => {
      const headingMetrics = Array.from(doc.querySelectorAll<HTMLElement>(
        `.cm-line[${HEADING_ATTRIBUTE}]`
      ), line => ({
        guide: line.querySelector<HTMLElement>(":scope > ." + HEADING_GUIDE_CLASS),
        arrow: line.querySelector<HTMLElement>(".cm-fold-indicator"),
        style: doc.defaultView?.getComputedStyle(line)
      })).map(({ guide, arrow, style }) => ({
        guide, arrow,
        border: style?.borderBlockEndWidth,
        padding: style?.paddingBlockStart
      }));
      for (const { guide, arrow, border, padding } of headingMetrics) {
        if (border) guide?.style.setProperty(BORDER_STYLE, border);
        if (padding) arrow?.style.setProperty(FOLD_TOP_STYLE, padding);
      }

      doc
        .querySelectorAll<HTMLElement>(".markdown-source-view.mod-cm6 .cm-content")
        .forEach(container => {
          container
            .querySelectorAll<HTMLElement>(
              ".cm-embed-block, .image-embed, .internal-embed.image-embed"
            )
            .forEach(widget => {
              const block = widget.closest<HTMLElement>(".cm-embed-block") ?? widget;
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
              extensions.set(line, Math.max(extensions.get(line) ?? 0, extension));
            });
        });

      doc.querySelectorAll<HTMLElement>(`.cm-line[${DEPTH_ATTRIBUTE}]`).forEach(line => {
        const extension = extensions.get(line);
        if (extension === undefined) {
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

  private observeTableGuides(
    tables: Set<HTMLElement>, lines: Set<HTMLElement>, extensions: Map<HTMLElement, number>
  ): void {
    for (const table of this.observedTables) {
      if (!tables.has(table)) this.tableResizeObserver?.unobserve(table);
    }
    for (const table of tables) {
      if (!this.observedTables.has(table)) this.tableResizeObserver?.observe(table);
    }
    this.observedTables = tables;

    // CodeMirror can replace a line's inline styles while activating a table cell.
    // Restore the guide in the mutation microtask, before the next paint.
    if (lines.size !== this.tableLineExtensions.size ||
        [...lines].some(line => !this.tableLineExtensions.has(line))) {
      this.tableLineObserver?.disconnect();
      for (const line of lines) {
        this.tableLineObserver?.observe(line, { attributes: true, attributeFilter: ["style"] });
      }
    }
    this.tableLineExtensions = new Map(
      Array.from(lines, line => [line, (extensions.get(line) ?? 0) + "px"])
    );
  }

  private findWidgetSourceLine(widget: HTMLElement): HTMLElement | null {
    const parentLine = widget.closest<HTMLElement>(`.cm-line[${DEPTH_ATTRIBUTE}]`);
    if (parentLine !== null) {
      return parentLine;
    }

    let sibling = widget.previousElementSibling;
    while (sibling !== null) {
      if (
        sibling.instanceOf(HTMLElement) &&
        sibling.matches(`.cm-line[${DEPTH_ATTRIBUTE}]`)
      ) {
        return sibling;
      }
      sibling = sibling.previousElementSibling;
    }

    return null;
  }

  private copyOutlineAttributes(
    source: HTMLElement,
    target: HTMLElement
  ): void {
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

  private updateReadingViews(): void {
    const rendererBlocks = this.getReadingRendererBlocks();

    this.getDocuments().forEach(doc => doc
      .querySelectorAll<HTMLElement>(".markdown-preview-view .markdown-preview-sizer")
      .forEach(container => {
        this.updateReadingBlocks(
          rendererBlocks.get(container) ?? this.getReadingBlocks(container),
          container
        );
      }));
  }

  private getReadingRendererBlocks(): Map<HTMLElement, HTMLElement[]> {
    const rendererBlocks = new Map<HTMLElement, HTMLElement[]>();
    this.app.workspace.getLeavesOfType("markdown").forEach(leaf => {
      const renderer = (leaf.view as MarkdownViewLike).modes?.preview?.renderer;
      const sectionElements = renderer?.sections
        ?.map(section => section.el)
        .filter(isHtmlElement) ?? [];
      const container = sectionElements.find(section => section.isConnected)
        ?.closest<HTMLElement>(".markdown-preview-sizer");

      if (container) {
        // Keep the renderer's document order, including headings outside the viewport.
        rendererBlocks.set(container, this.getReadingBlocksFromSections(sectionElements));
      }
    });
    return rendererBlocks;
  }

  private updateReadingBlocks(blocks: HTMLElement[], container: HTMLElement): void {
    const ancestors: HeadingAncestor[] = [];
    const headings = new Map<HTMLElement, HTMLElement>();
    blocks.forEach(element => {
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

    // Detached or collapsed blocks still contribute ancestry but have no usable geometry.
    const visibleBlocks = blocks
      .filter(block => block.isConnected && block.getClientRects().length > 0)
      .map(block => {
        const rect = block.getBoundingClientRect();
        const win = block.ownerDocument?.defaultView;
        const heading = headings.get(block);
        const nativeArrow = heading?.querySelector<HTMLElement>(".heading-collapse-indicator");
        const mobileArrow = block.querySelector<HTMLElement>(":scope > .sts-mobile-fold-indicator");
        const headingStyle = heading && win?.getComputedStyle(heading);
        const padding = Number.parseFloat(headingStyle?.paddingBlockStart ?? "") || 0;
        const foldTop = mobileArrow && heading
          ? heading.getBoundingClientRect().top - rect.top + padding
          : padding;
        return {
          block, rect, foldTop,
          arrow: nativeArrow ?? mobileArrow,
          lineHeight: headingStyle?.lineHeight,
          separator: block.hasAttribute(SEPARATOR_ATTRIBUTE),
          border: heading ? win?.getComputedStyle(block).borderBlockEndWidth : undefined
        };
      });
    const baseLeft = visibleBlocks[0]?.rect.left;
    if (baseLeft === undefined) return;

    let previousBottom: number | undefined;
    for (const { block, rect, separator, border, arrow, foldTop, lineHeight } of visibleBlocks) {
      const gap = previousBottom === undefined ? 0 : Math.max(0, rect.top - previousBottom);
      block.style.setProperty(X_OFFSET_STYLE, (rect.left - baseLeft) + "px");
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

  private isReadingSeparator(element: HTMLElement): boolean {
    return element.matches("hr, .el-hr") || element.querySelector(":scope > hr") !== null;
  }

  private updateMobileFoldArrow(
    container: HTMLElement,
    element: HTMLElement,
    level: number | null
  ): void {
    if (!Platform.isMobile || level === null) {
      return;
    }

    element.setAttribute(MOBILE_HEADING_ATTRIBUTE, String(level));
    if (element.querySelector(".heading-collapse-indicator") !== null) {
      return;
    }

    let arrow = element.querySelector<HTMLButtonElement>(
      ":scope > .sts-mobile-fold-indicator"
    );
    if (arrow !== null) {
      return;
    }

    arrow = element.ownerDocument.createElement("button");
    arrow.type = "button";
    arrow.className = "sts-mobile-fold-indicator";
    arrow.setAttribute("aria-label", "折叠标题");
    setIcon(arrow, "chevron-down");
    arrow.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const collapsed =
        element.getAttribute(MOBILE_COLLAPSED_ATTRIBUTE) === "true";
      element.setAttribute(MOBILE_COLLAPSED_ATTRIBUTE, String(!collapsed));
      arrow?.setAttribute(
        "aria-label",
        collapsed ? "折叠标题" : "展开标题"
      );
      this.applyMobileCollapsedSections(this.getReadingBlocks(container));
      this.scheduleReadingViewUpdate();
    });
    element.prepend(arrow);
  }

  private applyMobileCollapsedSections(blocks: HTMLElement[]): void {
    if (!Platform.isMobile) {
      return;
    }

    if (!this.settings.enableIndentation || !this.settings.showFoldArrows) {
      blocks.forEach(element => {
        element.classList.remove("sts-mobile-section-hidden");
      });
      return;
    }

    const collapsedLevels: number[] = [];
    blocks.forEach(element => {
      const levelValue = element.getAttribute(MOBILE_HEADING_ATTRIBUTE);
      const level = levelValue === null
        ? null
        : Number.parseInt(levelValue, 10);

      if (level !== null) {
        while (
          collapsedLevels.length > 0 &&
          collapsedLevels[collapsedLevels.length - 1] >= level
        ) {
          collapsedLevels.pop();
        }
      }

      element.classList.toggle(
        "sts-mobile-section-hidden",
        collapsedLevels.length > 0
      );

      if (
        level !== null &&
        element.getAttribute(MOBILE_COLLAPSED_ATTRIBUTE) === "true"
      ) {
        collapsedLevels.push(level);
      }
    });
  }

  private getReadingBlocks(container: HTMLElement): HTMLElement[] {
    const sections = Array.from(
      container.querySelectorAll<HTMLElement>(".markdown-preview-section")
    );

    if (sections.length > 0) {
      return this.getReadingBlocksFromSections(sections);
    }

    return Array.from(container.children).filter(
      (child): child is HTMLElement => this.isReadingBlock(child)
    );
  }

  private getReadingBlocksFromSections(sections: HTMLElement[]): HTMLElement[] {
    const blocks: HTMLElement[] = [];

    sections.forEach(section => {
      if (section.closest(".markdown-embed") !== null) {
        return;
      }

      const roots = section.classList.contains("markdown-preview-section")
        ? [section]
        : Array.from(section.querySelectorAll<HTMLElement>(".markdown-preview-section"));

      if (roots.length === 0) {
        if (this.isReadingBlock(section)) {
          blocks.push(section);
        }
        return;
      }

      roots.forEach(root => {
        Array.from(root.children).forEach(child => {
          if (this.isReadingBlock(child)) {
            blocks.push(child);
          }
        });
      });
    });

    return blocks;
  }

  private isReadingBlock(element: Element): element is HTMLElement {
    return isHtmlElement(element) &&
      !element.classList.contains("mod-header") &&
      !element.classList.contains("markdown-preview-pusher");
  }

  private readingHeading(element: HTMLElement): HTMLElement | null {
    return element.matches("h1,h2,h3,h4,h5,h6")
      ? element
      : element.querySelector<HTMLElement>(":scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > h5, :scope > h6");
  }

  private setOutlineAttributes(
    element: HTMLElement,
    ancestors: HeadingAncestor[]
  ): void {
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

  private clearOutlineAttributes(element: HTMLElement): void {
    element.removeAttribute(DEPTH_ATTRIBUTE);
    element.removeAttribute(WIDGET_ATTRIBUTE);
    element.removeAttribute(SEPARATOR_ATTRIBUTE);
    element.removeAttribute(HEADING_ATTRIBUTE);
    element.removeAttribute(BLANK_ATTRIBUTE);
    element.style.removeProperty(BORDER_STYLE);
    element.style.removeProperty(FOLD_COLOR_STYLE);
    const arrow = element.querySelector<HTMLElement>(".heading-collapse-indicator, .cm-fold-indicator");
    arrow?.style.removeProperty(FOLD_TOP_STYLE);
    arrow?.style.removeProperty(FOLD_LINE_HEIGHT_STYLE);
    element.querySelector(":scope > ." + HEADING_GUIDE_CLASS)?.remove();
    element.querySelector(":scope > .sts-mobile-fold-indicator")?.remove();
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
}

class StsIndentationSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: StsIndentationPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName("启用缩进")
      .setDesc("控制 STS-indentation 的缩进、层级线和替代折叠箭头。")
      .addToggle(toggle => {
        toggle
          .setValue(this.plugin.settings.enableIndentation)
          .onChange(async value => {
            await this.plugin.updateSettings({ enableIndentation: value });
          });
      });

    new Setting(containerEl)
      .setName("收起列表和表格前的空行")
      .setDesc("在实时预览和源码模式中收起紧邻列表或表格的一个空行。光标移入时，表格前的空行保持收起，列表前的空行会展开。")
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.compactLists)
        .onChange(async value => this.plugin.updateSettings({ compactLists: value })));

    new Setting(containerEl)
      .setName("每级缩进宽度（空格数）")
      .setDesc("以正文的空格宽度为单位。0 使用默认宽度。")
      .addSlider(slider => slider
        .setLimits(0, 24, 1)
        .setDynamicTooltip()
        .setValue(this.plugin.settings.indentSpaces)
        .onChange(async value => this.plugin.updateSettings({ indentSpaces: value })));

    new Setting(containerEl)
      .setName("显示层级线")
      .setDesc("在标题父子层级之间显示垂直引导线。")
      .addToggle(toggle => {
        toggle
          .setValue(this.plugin.settings.showGuides)
          .onChange(async value => {
            await this.plugin.updateSettings({ showGuides: value });
          });
      });

    new Setting(containerEl)
      .setName("显示折叠箭头")
      .setDesc("在标题左侧始终显示折叠箭头，与层级线留出间距。")
      .addToggle(toggle => {
        toggle
          .setValue(this.plugin.settings.showFoldArrows)
          .onChange(async value => {
            await this.plugin.updateSettings({ showFoldArrows: value });
          });
      });

    new Setting(containerEl)
      .setName("层级线和折叠箭头颜色跟随标题")
      .setDesc("每条层级线和折叠箭头使用对应标题的主题颜色。关闭后统一使用主题的缩进线颜色。")
      .addToggle(toggle => {
        toggle
          .setValue(this.plugin.settings.colorGuidesByHeading)
          .onChange(async value => {
            await this.plugin.updateSettings({ colorGuidesByHeading: value });
          });
      });

    new Setting(containerEl)
      .setName("层级线粗细")
      .setDesc("调整层级线宽度和折叠箭头的笔画粗细，层级线范围为 0.1–2.0 px。")
      .addSlider(slider => {
        slider
          .setLimits(0.1, 2, 0.1)
          .setValue(this.plugin.settings.guideLineWidth)
          .onChange(async value => {
            await this.plugin.updateSettings({ guideLineWidth: value });
          });
      });
  }
}
