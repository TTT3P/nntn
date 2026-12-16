import {
  projectCustomerMenu,
  type CustomerMenu,
  type PublishedMenuSnapshot,
} from "./menuVersion.ts";

export type MenuPaperSize = "A4" | "A3";
export type MenuOrientation = "portrait" | "landscape";
export type MenuLayoutDensity = "comfortable" | "compact";

export interface MenuLayoutTemplate {
  readonly templateId: string;
  readonly revision: number;
  readonly paperSize: MenuPaperSize;
  readonly orientation: MenuOrientation;
  readonly columnCount: number;
  readonly panelsPerSheet: 1 | 2;
  readonly density: MenuLayoutDensity;
}

export interface CustomerMenuLayoutPlan {
  readonly menuVersionId: string;
  readonly menuVersionNumber: number;
  readonly snapshotPublishedAt: string;
  readonly templateId: string;
  readonly templateRevision: number;
  readonly paperSize: MenuPaperSize;
  readonly orientation: MenuOrientation;
  readonly columnCount: number;
  readonly panelsPerSheet: 1 | 2;
  readonly density: MenuLayoutDensity;
  readonly requiresVisualOverflowCheck: true;
  readonly panels: readonly CustomerMenu[];
}

export type MenuLayoutTemplateErrorCode =
  | "INVALID_MENU_LAYOUT_IDENTITY"
  | "INVALID_MENU_LAYOUT_REVISION"
  | "INVALID_MENU_LAYOUT_CONFIGURATION"
  | "UNSUPPORTED_MENU_LAYOUT_COMBINATION";

export class MenuLayoutTemplateError extends Error {
  readonly code: MenuLayoutTemplateErrorCode;

  constructor(code: MenuLayoutTemplateErrorCode) {
    super(code);
    this.name = "MenuLayoutTemplateError";
    this.code = code;
  }
}

function fail(code: MenuLayoutTemplateErrorCode): never {
  throw new MenuLayoutTemplateError(code);
}

function maximumColumns(
  paperSize: MenuPaperSize,
  orientation: MenuOrientation,
  panelsPerSheet: 1 | 2,
): number {
  if (panelsPerSheet === 2) {
    if (paperSize === "A4") return 1;
    return 2;
  }
  if (paperSize === "A4") return orientation === "portrait" ? 2 : 3;
  return orientation === "portrait" ? 3 : 4;
}

function validPanelCount(value: number): value is 1 | 2 {
  return value === 1 || value === 2;
}

function validPaperSize(value: unknown): value is MenuPaperSize {
  return value === "A4" || value === "A3";
}

function validOrientation(value: unknown): value is MenuOrientation {
  return value === "portrait" || value === "landscape";
}

function validDensity(value: unknown): value is MenuLayoutDensity {
  return value === "comfortable" || value === "compact";
}

export function supportedMenuColumnCounts(input: {
  readonly paperSize: MenuPaperSize;
  readonly orientation: MenuOrientation;
  readonly panelsPerSheet: 1 | 2;
}): readonly number[] {
  if (
    !validPaperSize(input.paperSize)
    || !validOrientation(input.orientation)
    || !validPanelCount(input.panelsPerSheet)
  ) {
    fail("INVALID_MENU_LAYOUT_CONFIGURATION");
  }
  const maximum = maximumColumns(
    input.paperSize,
    input.orientation,
    input.panelsPerSheet,
  );
  return Array.from({ length: maximum }, (_, index) => index + 1);
}

export function createMenuLayoutTemplate(input: {
  readonly templateId: string;
  readonly revision: number;
  readonly paperSize: MenuPaperSize;
  readonly orientation: MenuOrientation;
  readonly columnCount: number;
  readonly panelsPerSheet: number;
  readonly density: MenuLayoutDensity;
}): MenuLayoutTemplate {
  if (input.templateId.trim() === "") fail("INVALID_MENU_LAYOUT_IDENTITY");
  if (!Number.isSafeInteger(input.revision) || input.revision < 1) {
    fail("INVALID_MENU_LAYOUT_REVISION");
  }
  if (
    !validPaperSize(input.paperSize)
    || !validOrientation(input.orientation)
    || !validDensity(input.density)
  ) {
    fail("INVALID_MENU_LAYOUT_CONFIGURATION");
  }
  if (
    !Number.isSafeInteger(input.columnCount)
    || input.columnCount < 1
    || !validPanelCount(input.panelsPerSheet)
    || input.columnCount > maximumColumns(
      input.paperSize,
      input.orientation,
      input.panelsPerSheet,
    )
  ) {
    fail("UNSUPPORTED_MENU_LAYOUT_COMBINATION");
  }
  return {
    templateId: input.templateId.trim(),
    revision: input.revision,
    paperSize: input.paperSize,
    orientation: input.orientation,
    columnCount: input.columnCount,
    panelsPerSheet: input.panelsPerSheet,
    density: input.density,
  };
}

export function planCustomerMenuLayout(
  snapshot: PublishedMenuSnapshot,
  template: MenuLayoutTemplate,
): CustomerMenuLayoutPlan {
  const validatedTemplate = createMenuLayoutTemplate(template);
  const customerMenu = projectCustomerMenu(snapshot);
  return {
    menuVersionId: snapshot.menuVersionId,
    menuVersionNumber: snapshot.versionNumber,
    snapshotPublishedAt: snapshot.publishedAt,
    templateId: validatedTemplate.templateId,
    templateRevision: validatedTemplate.revision,
    paperSize: validatedTemplate.paperSize,
    orientation: validatedTemplate.orientation,
    columnCount: validatedTemplate.columnCount,
    panelsPerSheet: validatedTemplate.panelsPerSheet,
    density: validatedTemplate.density,
    requiresVisualOverflowCheck: true,
    panels: Array.from(
      { length: validatedTemplate.panelsPerSheet },
      () => structuredClone(customerMenu),
    ),
  };
}
