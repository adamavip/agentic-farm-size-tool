"""Turn the published maps and boundaries into the compact files the app reads.

Outputs
  frontend/data/cells.bin      one record per 10 km cell (columns, then percentiles)
  frontend/data/weights.bin    which cells belong to which area, and how much of each
  frontend/data/areas.json     countries, regions, districts and their position in weights.bin
  frontend/data/manifest.json  layout, sources, checksums and check results
  frontend/public/geo/         simplified outlines for the map
  frontend/public/layers/      coloured map layers (Web Mercator PNG) and their legends

Farms in a cell are the published count (cropland / predicted mean farm size).
A cell that crosses a border is shared between areas by overlap, so districts add
up to regions, regions to countries, and countries to the whole map.
"""

from __future__ import annotations

import hashlib
import json
import math
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np
import rasterio
import shapely
from PIL import Image
from rasterio.warp import Resampling, calculate_default_transform, reproject
from shapely.geometry import mapping, shape

HERE = Path(__file__).parent
MAPS = HERE.parent / "data"
BOUNDS = HERE / "raw" / "boundaries_v6"
APP = HERE.parent / "frontend"
OUT = APP / "data"
GEO = APP / "public" / "geo"
LAYERS = APP / "public" / "layers"

LEVELS = ("ADM0", "ADM1", "ADM2")
SIMPLIFY = 0.01  # degrees, about 1 km: a tenth of a cell
QUANTILE_SCALE = 0.001  # ha per step in the packed percentiles
# Boundary files to leave out, as ("ISO3", "ADM2"), for example over a licence.
EXCLUDED: set[tuple[str, str]] = set()


def left_out() -> set[tuple[str, str]]:
    """Levels the app does not offer: unclear licence, or no file."""
    records = json.loads((BOUNDS / "licences.json").read_text(encoding="utf-8"))
    return EXCLUDED | {(r["iso"], r["level"]) for r in records if r.get("missing")}


COLUMNS = [
    "lon", "lat", "farms", "cropland_ha", "mean_farm_ha",
    "population_per_km2", "cattle_head", "rainfall_mm", "maize_potential_kg_ha",
    "travel_minutes",
]
COUNTRY_NAMES = {
    "CIV": "Côte d'Ivoire", "COD": "DR Congo", "COG": "Congo", "CAF": "Central African Republic",
    "GMB": "Gambia", "GNB": "Guinea-Bissau", "SWZ": "Eswatini", "TZA": "Tanzania", "ZAF": "South Africa",
    "SSD": "South Sudan", "GNQ": "Equatorial Guinea", "BEN": "Benin", "CMR": "Cameroon", "DJI": "Djibouti",
    "KEN": "Kenya", "NAM": "Namibia", "NGA": "Nigeria", "SLE": "Sierra Leone",
}
# One green, light to dark, from the CGIAR brand greens. The first step is dark
# enough to see on a white background.
RAMP = ["#b9f2e2", "#7fe3c8", "#3ccfa8", "#00b389", "#008c6b", "#06604b", "#02221a"]


def read(name: str) -> tuple[np.ndarray, rasterio.Affine]:
    with rasterio.open(MAPS / name) as source:
        return source.read().astype("float64"), source.transform


def clean_name(value: object) -> str:
    return " ".join(str(value or "").split())


def polygons_only(geometry: shapely.Geometry) -> shapely.Geometry:
    geometry = shapely.make_valid(geometry)
    if geometry.geom_type in ("Polygon", "MultiPolygon"):
        return geometry
    parts = [g for g in shapely.get_parts(geometry) if g.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.union_all(parts)


def load_country(job: tuple[str, np.ndarray, np.ndarray, float]) -> dict:
    """Outlines of one country and the overlap of each unit with each cell."""
    iso, lon, lat, size = job
    skip = left_out()
    result: dict = {"iso": iso, "levels": {}}
    for level in LEVELS:
        if (iso, level) in skip:
            continue
        path = BOUNDS / f"{iso}_{level}.geojson"
        features = json.loads(path.read_text(encoding="utf-8"))["features"]
        shapes = [polygons_only(shape(f["geometry"])) for f in features]
        names = [clean_name(f["properties"].get("shapeName")) for f in features]
        try:
            simple = list(shapely.coverage_simplify(shapes, SIMPLIFY))
        except shapely.errors.GEOSException:
            simple = [shapely.simplify(s, SIMPLIFY) for s in shapes]
        # Never let a small unit vanish.
        shapes = [polygons_only(s) if not s.is_empty else o for s, o in zip(simple, shapes)]
        if level == "ADM0" and len(shapes) > 1:
            shapes, names = [polygons_only(shapely.union_all(shapes))], [iso]
        tree = shapely.STRtree(shapes)
        half = size / 2
        boxes = shapely.box(lon - half, lat - half, lon + half, lat + half)
        cell, unit = tree.query(boxes, predicate="intersects")
        geometry = np.array(shapes, dtype=object)
        overlap = shapely.area(shapely.intersection(boxes[cell], geometry[unit])) / size**2
        keep = overlap > 1e-6
        result["levels"][level] = {
            "names": names, "shapes": shapes,
            "cell": cell[keep], "unit": unit[keep], "overlap": overlap[keep],
        }
    return result


def nearest(shapes: list, lon: np.ndarray, lat: np.ndarray) -> np.ndarray:
    return shapely.STRtree(shapes).nearest(shapely.points(lon, lat))


def normalise(cell: np.ndarray, value: np.ndarray, count: int) -> np.ndarray:
    total = np.bincount(cell, value, count)
    return value / total[cell]


def farms_below(q: np.ndarray, farms: np.ndarray, limit: float) -> float:
    return float((farms * (q < limit).mean(axis=0)).sum())


def layer_png(name: str, values: np.ndarray, transform, breaks: list[float]) -> dict:
    """Class the values, reproject to Web Mercator and write a transparent PNG."""
    classes = np.zeros(values.shape, "uint8")
    valid = np.isfinite(values)
    classes[valid] = np.digitize(values[valid], breaks) + 1
    height, width = values.shape
    left, top = transform.c, transform.f
    right, bottom = left + width * transform.a, top + height * transform.e
    target, w, h = calculate_default_transform(
        "EPSG:4326", "EPSG:3857", width, height, left, bottom, right, top, resolution=4600
    )
    warped = np.zeros((h, w), "uint8")
    reproject(classes, warped, src_transform=transform, src_crs="EPSG:4326",
              dst_transform=target, dst_crs="EPSG:3857", resampling=Resampling.nearest)
    palette = np.zeros((len(RAMP) + 1, 4), "uint8")
    for i, colour in enumerate(RAMP, 1):
        palette[i] = [int(colour[j:j + 2], 16) for j in (1, 3, 5)] + [235]
    Image.fromarray(palette[warped]).save(LAYERS / f"{name}.png", optimize=True)

    def lonlat(x: float, y: float) -> list[float]:
        radius = 6378137.0
        return [round(math.degrees(x / radius), 6),
                round(math.degrees(2 * math.atan(math.exp(y / radius)) - math.pi / 2), 6)]

    x0, y0 = target.c, target.f
    x1, y1 = x0 + w * target.a, y0 + h * target.e
    return {"breaks": breaks, "colours": RAMP,
            "corners": [lonlat(x0, y0), lonlat(x1, y0), lonlat(x1, y1), lonlat(x0, y1)]}


def write_geojson(path: Path, items: list[tuple[str, str, shapely.Geometry]]) -> None:
    features = [{"type": "Feature", "id": i, "properties": {"id": area, "name": name},
                 "geometry": mapping(shapely.set_precision(geometry, 0.001))}
                for i, (area, name, geometry) in enumerate(items) if not geometry.is_empty]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features},
                               separators=(",", ":"), ensure_ascii=False), encoding="utf-8")


def main() -> None:
    for folder in (OUT, GEO, LAYERS):
        folder.mkdir(parents=True, exist_ok=True)
    (spam, cropland, mean_size, _, farms), transform = read("nb_farms_per_grid_cell.tif")
    quantiles, _ = read("qrf_100quantiles_predictions_africa.tif")
    stack, _ = read("stacked_rasters_africa.tif")
    mask = np.isfinite(farms)
    row, col = np.where(mask)
    size = transform.a
    lon = transform.c + (col + 0.5) * size
    lat = transform.f + (row + 0.5) * transform.e
    count = len(lon)
    q = quantiles[:, mask]
    n = farms[mask]
    assert np.isfinite(q).all() and (np.diff(q, axis=0) >= -1e-9).all()

    # --- cells -------------------------------------------------------------
    layers = {k: stack[i][mask] for k, i in
              {"cattle": 1, "pop": 2, "rain": 7, "maize": 8, "market": 9}.items()}
    columns = [lon, lat, n, cropland[mask], mean_size[mask], layers["pop"], layers["cattle"],
               layers["rain"], layers["maize"], layers["market"]]
    assert len(columns) == len(COLUMNS) and all(np.isfinite(c).all() for c in columns)
    packed = np.floor(q / QUANTILE_SCALE + 1e-9)
    assert packed.max() < 65535
    with open(OUT / "cells.bin", "wb") as f:
        for column in columns:
            f.write(column.astype("<f4").tobytes())
        f.write(packed.T.astype("<u2").tobytes())  # 100 percentiles per cell

    # --- areas -------------------------------------------------------------
    isos = sorted({p.name[:3] for p in BOUNDS.glob("*_ADM0.geojson")})
    with ProcessPoolExecutor(6) as pool:
        countries = list(pool.map(load_country, [(iso, lon, lat, size) for iso in isos]))

    outline = [c["levels"]["ADM0"]["shapes"][0] for c in countries]
    cell = np.concatenate([c["levels"]["ADM0"]["cell"] for c in countries])
    owner = np.concatenate([np.full(len(c["levels"]["ADM0"]["cell"]), i) for i, c in enumerate(countries)])
    overlap = np.concatenate([c["levels"]["ADM0"]["overlap"] for c in countries])
    missing = np.setdiff1d(np.arange(count), cell)
    cell = np.concatenate([cell, missing])
    owner = np.concatenate([owner, nearest(outline, lon[missing], lat[missing])])
    overlap = np.concatenate([overlap, np.ones(len(missing))])
    share = normalise(cell, overlap, count)

    skip = left_out()
    assert not any(level == "ADM0" for _, level in skip), skip
    licences = {(r["iso"], r["level"]): r for r in json.loads((BOUNDS / "licences.json").read_text("utf-8"))}
    areas: list[dict] = []
    chunks: list[np.ndarray] = []
    offset = 0
    geo: dict[str, list] = {"adm0": [], "adm1": []}
    gap_fill = 0.0

    def add(area: str, name: str, level: int, iso: str, parent: str | None, geometry, cells, weights) -> None:
        nonlocal offset
        order = np.argsort(cells)
        record = np.empty(len(cells), dtype=[("cell", "<u4"), ("weight", "<f4")])
        record["cell"], record["weight"] = cells[order], weights[order]
        chunks.append(record)
        centre = shapely.point_on_surface(geometry)
        areas.append({"id": area, "name": name, "level": level, "iso": iso, "parent": parent,
                      "bbox": [round(v, 3) for v in geometry.bounds],
                      "centre": [round(centre.x, 4), round(centre.y, 4)],
                      "offset": offset, "count": len(cells)})
        offset += len(cells)

    for index, country in enumerate(countries):
        iso = country["iso"]
        mine = owner == index
        c_cell, c_share = cell[mine], share[mine]
        in_country = np.zeros(count)
        in_country[c_cell] = c_share
        name = COUNTRY_NAMES.get(iso) or country["levels"]["ADM0"]["names"][0]
        add(iso, name, 0, iso, None, outline[index], c_cell, c_share)
        geo["adm0"].append((iso, name, outline[index]))
        parents: list | None = None
        for number, level in ((1, "ADM1"), (2, "ADM2")):
            data = country["levels"].get(level)
            if data is None:
                continue
            keep = in_country[data["cell"]] > 0
            u_cell, unit, part = data["cell"][keep], data["unit"][keep], data["overlap"][keep]
            alone = np.setdiff1d(c_cell, u_cell)
            gap_fill += float((n[alone] * in_country[alone]).sum()) if number == 1 else 0.0
            if len(alone):
                u_cell = np.concatenate([u_cell, alone])
                unit = np.concatenate([unit, nearest(data["shapes"], lon[alone], lat[alone])])
                part = np.concatenate([part, np.ones(len(alone))])
            weight = normalise(u_cell, part, count) * in_country[u_cell]
            order = sorted(range(len(data["names"])), key=lambda i: data["names"][i])
            ids = {u: f"{iso}-{number}-{k + 1}" for k, u in enumerate(order)}
            items = []
            for u in order:
                geometry = data["shapes"][u]
                parent = iso
                if number == 2 and parents:
                    centre = shapely.point_on_surface(geometry)
                    tree = shapely.STRtree([p[1] for p in parents])
                    parent = parents[int(tree.nearest(centre))][0]
                chosen = unit == u
                add(ids[u], data["names"][u], number, iso, parent, geometry, u_cell[chosen], weight[chosen])
                items.append((ids[u], data["names"][u], geometry))
            if number == 1:
                parents = [(a, g) for a, _, g in items]
                geo["adm1"] += items
            else:
                write_geojson(GEO / "adm2" / f"{iso}.json", items)
    write_geojson(GEO / "adm0.json", geo["adm0"])
    write_geojson(GEO / "adm1.json", geo["adm1"])
    np.concatenate(chunks).tofile(OUT / "weights.bin")
    (OUT / "areas.json").write_text(json.dumps(areas, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # --- map layers --------------------------------------------------------
    legends = {
        "median": layer_png("median", quantiles[49], transform, [0.25, 0.5, 0.75, 1, 1.5, 2.5]),
        "density": layer_png("density", farms, transform, [100, 250, 500, 1000, 2500, 5000]),
        "under-half": layer_png("under-half", np.where(mask, (quantiles < 0.5).mean(0) * 100, np.nan),
                                transform, [5, 10, 20, 30, 45, 60]),
    }
    (LAYERS / "legends.json").write_text(json.dumps(legends), encoding="utf-8")

    # --- checks ------------------------------------------------------------
    total = float(n.sum())
    table = np.concatenate(chunks)
    sums = {a["id"]: float((n[table["cell"][a["offset"]:a["offset"] + a["count"]]]
                            * table["weight"][a["offset"]:a["offset"] + a["count"]]).sum()) for a in areas}
    by_level = {level: sum(v for a, v in zip(areas, sums.values()) if a["level"] == level) for level in (0, 1, 2)}
    worst = max(abs(sum(sums[a["id"]] for a in areas if a["iso"] == iso and a["level"] == level) / sums[iso] - 1)
                for iso in isos for level in (1, 2) if (iso, f"ADM{level}") not in skip and sums[iso] > 0)
    v = np.floor(q / QUANTILE_SCALE + 1e-9)
    hist = np.zeros(65536)
    for p in range(100):
        hist += np.bincount(v[p].astype(int), n / 100, 65536)
    median = float(np.searchsorted(np.cumsum(hist), total / 2) * QUANTILE_SCALE)
    values = {"farms": total, "under_0_5": farms_below(q, n, 0.5), "under_1": farms_below(q, n, 1.0),
              "median_ha": median, "mean_ha": float(cropland[mask].sum() / total)}
    paper = {"farms": 75e6, "under_0_5": 24e6, "under_1": 40e6, "median_ha": 0.9, "mean_ha": 1.7}
    checks = {k: {"map": round(values[k], 4), "paper": paper[k],
                  "difference_pct": round((values[k] / paper[k] - 1) * 100, 1)} for k in paper}
    assert abs(by_level[0] / total - 1) < 1e-4, by_level
    assert worst < 1e-3, worst

    def digest(path: Path) -> str:
        return hashlib.sha256(path.read_bytes()).hexdigest()

    manifest = {
        "built": date.today().isoformat(), "cells": count, "cell_size_deg": size,
        "columns": COLUMNS, "percentiles": 100, "percentile_scale_ha": QUANTILE_SCALE,
        "origin": [transform.c, transform.f], "areas": dict(Counter(str(a["level"]) for a in areas)),
        "checks": checks, "largest_sum_gap": worst,
        "farms_placed_by_nearest_region": round(gap_fill),
        "maps": {name: hashlib.md5((MAPS / name).read_bytes()).hexdigest() for name in
                 ("nb_farms_per_grid_cell.tif", "qrf_100quantiles_predictions_africa.tif", "stacked_rasters_africa.tif")},
        "outputs": {name: digest(OUT / name) for name in ("cells.bin", "weights.bin", "areas.json")},
        "boundaries": [{k: licences[iso, level].get(k) for k in ("iso", "level", "source", "year", "licence")}
                       for iso in isos for level in LEVELS if (iso, level) not in skip],
        "boundaries_left_out": [f"{iso} {level}" for iso, level in sorted(skip)],
    }
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: manifest[k] for k in ("cells", "areas", "checks", "largest_sum_gap",
                                               "farms_placed_by_nearest_region")}, indent=1))
    print("cattle in mapped cells, millions:", round(layers["cattle"].sum() / 1e6, 1))
    for path in sorted([*OUT.glob("*"), *GEO.glob("*.json"), *LAYERS.glob("*")]):
        print(f"{path.relative_to(APP)}: {path.stat().st_size / 1e6:.2f} MB")
    print(f"adm2 outlines: {sum(p.stat().st_size for p in (GEO / 'adm2').glob('*')) / 1e6:.1f} MB")


if __name__ == "__main__":
    sys.exit(main())
