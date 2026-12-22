import type { Geometry } from "geojson";
export type AreaLevel = 0 | 1 | 2;

/** A country, region or district from the boundary files. */
export type AreaRecord = {
  id: string;
  name: string;
  level: AreaLevel;
  iso: string;
  parent: string | null;
  bbox: [number, number, number, number];
  centre: [number, number];
  offset: number;
  count: number;
};

/** Any area the tools can work on, including circles and travel-time areas. */
export type Area = {
  id: string;
  name: string;
  kind: "region" | "country" | "admin1" | "admin2" | "circle" | "travel_time";
  /** "Dedza, Central Region, Malawi" */
  fullName: string;
  isos: string[];
  bbox: [number, number, number, number];
  centre: [number, number];
  cells: Uint32Array;
  weights: Float32Array;
  outline?: Geometry;
};

export type AreaRef = Pick<Area, "id" | "name" | "kind" | "fullName" | "bbox" | "centre"> & {
  outline?: Geometry;
};

export type FigureKind = "map" | "survey" | "paper" | "scenario";

/** One number a tool returned. The model cites the id; the app shows the rest. */
export type Figure = {
  id: string;
  label: string;
  value: number;
  /** Rounded for reading, with its unit: "412,000 farms". */
  display: string;
  unit: string;
  kind: FigureKind;
  source: SourceKey;
  method: string;
};

export type SourceKey =
  | "maps"
  | "paper"
  | "survey"
  | "spam"
  | "population"
  | "cattle"
  | "rainfall"
  | "maize"
  | "travel"
  | "mapbox"
  | "scenario";

export type SizeClass = {
  label: string;
  min: number;
  max: number | null;
  farms: number;
  farmShare: number;
  landShare: number;
};

export type Reliability = {
  level: "stronger" | "moderate" | "weak";
  reasons: string[];
};

export type ToolResult = {
  areas: AreaRef[];
  figures: Figure[];
  notes: string[];
  reliability?: Reliability;
  classes?: { areaId: string; areaName: string; classes: SizeClass[] }[];
  table?: { columns: string[]; rows: (string | number)[][] };
  points?: { lon: number; lat: number; label: string }[];
};
