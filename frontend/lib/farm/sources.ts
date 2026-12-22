import type { SourceKey } from "./types";

export type Source = { title: string; detail: string; url?: string };

export const PAPER_URL = "https://doi.org/10.1038/s43016-026-01474-2";
export const DATA_URL = "https://doi.org/10.5281/zenodo.19547104";

export const SOURCES: Record<SourceKey, Source> = {
  maps: {
    title: "Farm size maps, Hougni et al. 2026",
    detail: "Modelled estimates for 10 km grid cells, trained on household surveys from 16 countries.",
    url: DATA_URL,
  },
  paper: {
    title: "Hougni et al. 2026, Nature Food 7, 1322-1332",
    detail: "Figure as printed in the paper.",
    url: PAPER_URL,
  },
  survey: {
    title: "Household surveys, Table 1 of Hougni et al. 2026",
    detail: "Published country summary of national household surveys (LSMS and Zambia's RALS).",
    url: PAPER_URL,
  },
  spam: {
    title: "Cropland area, Hougni et al. 2026 maps",
    detail: "Mean of six cropland maps, as used for the published farm counts.",
    url: DATA_URL,
  },
  population: {
    title: "Population density layer, Hougni et al. 2026 maps",
    detail: "Gridded population for 2020, as used to predict farm size.",
    url: DATA_URL,
  },
  cattle: {
    title: "Cattle layer, Hougni et al. 2026 maps",
    detail: "Gridded cattle numbers, circa 2020, as used to predict farm size.",
    url: DATA_URL,
  },
  rainfall: {
    title: "Rainfall layer, Hougni et al. 2026 maps",
    detail: "30-year average annual rainfall. Not a forecast.",
    url: DATA_URL,
  },
  maize: {
    title: "Maize potential layer, Hougni et al. 2026 maps",
    detail: "Simulated water-limited maize yield: what rainfall allows, not what farmers harvest.",
    url: DATA_URL,
  },
  travel: {
    title: "Travel time layer, Hougni et al. 2026 maps",
    detail: "Modelled travel time to the nearest town of 50,000 people or more.",
    url: DATA_URL,
  },
  mapbox: {
    title: "Mapbox",
    detail: "Place search and travel-time areas.",
    url: "https://www.mapbox.com/about/maps/",
  },
  scenario: {
    title: "Your assumptions",
    detail: "Worked out from the maps and the assumptions you gave. Not a forecast.",
  },
};
