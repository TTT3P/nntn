import {
  createMenuLayoutTemplate,
  MenuLayoutTemplateError,
  type MenuLayoutDensity,
  type MenuLayoutTemplate,
  type MenuOrientation,
  type MenuPaperSize,
} from "../../domain/menuProduction/menuLayoutTemplate.ts";

export type MenuLayoutUrlState =
  | { readonly state: "ready"; readonly template: MenuLayoutTemplate }
  | { readonly state: "invalid" };

const DEFAULT_LAYOUT: MenuLayoutTemplate = createMenuLayoutTemplate({
  templateId: "menu-A4-portrait-c2-p1-comfortable",
  revision: 1,
  paperSize: "A4",
  orientation: "portrait",
  columnCount: 2,
  panelsPerSheet: 1,
  density: "comfortable",
});

function exactValue<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.includes(value as T) ? value as T : null;
}

export function parseMenuLayoutUrlState(params: URLSearchParams): MenuLayoutUrlState {
  const keys = ["paper", "orientation", "columns", "panels", "density"];
  if (keys.every((key) => params.get(key) === null)) {
    return { state: "ready", template: structuredClone(DEFAULT_LAYOUT) };
  }
  if (keys.some((key) => params.get(key) === null)) return { state: "invalid" };
  const paperSize = exactValue<MenuPaperSize>(params.get("paper"), ["A4", "A3"]);
  const orientation = exactValue<MenuOrientation>(
    params.get("orientation"),
    ["portrait", "landscape"],
  );
  const density = exactValue<MenuLayoutDensity>(params.get("density"), ["comfortable", "compact"]);
  const columnCount = Number(params.get("columns"));
  const panelsPerSheet = Number(params.get("panels"));
  if (paperSize === null || orientation === null || density === null) return { state: "invalid" };
  try {
    return {
      state: "ready",
      template: createMenuLayoutTemplate({
        templateId: `menu-${paperSize}-${orientation}-c${columnCount}-p${panelsPerSheet}-${density}`,
        revision: 1,
        paperSize,
        orientation,
        columnCount,
        panelsPerSheet,
        density,
      }),
    };
  } catch (error) {
    if (error instanceof MenuLayoutTemplateError) return { state: "invalid" };
    throw error;
  }
}

export function serializeMenuLayoutUrlState(template: MenuLayoutTemplate): URLSearchParams {
  return new URLSearchParams({
    paper: template.paperSize,
    orientation: template.orientation,
    columns: String(template.columnCount),
    panels: String(template.panelsPerSheet),
    density: template.density,
  });
}
