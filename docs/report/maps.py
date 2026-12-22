"""Draw the report's maps from the published rasters. Run: python maps.py"""
import json
from pathlib import Path
import numpy as np, rasterio, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import LineCollection, PolyCollection
from matplotlib.colors import BoundaryNorm, ListedColormap

ROOT = Path(__file__).resolve().parents[2]
GEO, OUT = ROOT / "frontend/public/geo", Path(__file__).parent / "assets"
RAMP = ["#b9f2e2", "#7fe3c8", "#3ccfa8", "#00b389", "#008c6b", "#06604b", "#02221a"]
EXTENT = (-18.6, 52, -35.6, 27.6)

def rings(path):
    for f in json.loads(path.read_text(encoding="utf-8"))["features"]:
        g = f["geometry"]
        for poly in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []):
            yield f["properties"]["id"], poly

def read(name, band=None):
    with rasterio.open(ROOT / "data" / name) as s:
        b = s.bounds
        return s.read(band).astype("float64"), (b.left, b.right, b.bottom, b.top)

def axes(width):
    w, h = EXTENT[1] - EXTENT[0], EXTENT[3] - EXTENT[2]
    fig = plt.figure(figsize=(width, width * h / w)); ax = fig.add_axes([0, 0, 1, 1])
    ax.set(xlim=EXTENT[:2], ylim=EXTENT[2:]); ax.axis("off"); return fig, ax

LINES = [np.array(r[0]) for _, r in rings(GEO / "adm0.json")]

def raster(name, values, extent, breaks, ramp, land, line, width=4.2, lw=.35):
    fig, ax = axes(width)
    ax.add_collection(PolyCollection(LINES, facecolors=land, edgecolors="none"))
    norm = BoundaryNorm([-1e9, *breaks, 1e9], len(ramp))
    ax.imshow(np.ma.masked_invalid(values), extent=extent, cmap=ListedColormap(ramp), norm=norm, interpolation="nearest", zorder=2)
    ax.add_collection(LineCollection(LINES, colors=line, linewidths=lw, zorder=3))
    ax.set(xlim=EXTENT[:2], ylim=EXTENT[2:]); ax.set_aspect("equal")
    fig.savefig(OUT / f"{name}.png", dpi=400, transparent=True); plt.close(fig)

median, ex = read("qrf_100quantiles_predictions_africa.tif", 50)
farms, ex2 = read("nb_farms_per_grid_cell.tif", 5)
q, _ = read("qrf_100quantiles_predictions_africa.tif")
half = np.where(np.isfinite(q[0]), (q < .5).mean(0) * 100, np.nan)
grey, line = "#efefea", "#ffffff"
raster("map-median", median, ex, [.25, .5, .75, 1, 1.5, 2.5], RAMP, grey, line)
raster("map-farms", farms, ex2, [100, 250, 500, 1000, 2500, 5000], RAMP, grey, line)
raster("map-half", half, ex, [5, 10, 20, 30, 45, 60], RAMP, grey, line)
# Cover: the smallest farms glow brightest on the dark green.
raster("map-cover", median, ex, [.25, .5, .75, 1, 1.5, 2.5],
       ["#9dffe8", "#58fbd4", "#18f2be", "#00c99a", "#00a07b", "#0a7a60", "#0b5c49"], "#0a4437", "#033529", width=8, lw=.7)

labels = json.loads((Path(__file__).parent / "reliability-labels.json").read_text())
colour = {"stronger": "#06604b", "moderate": "#3ccfa8", "weak": "#d9cfa3", "none": "#ecece8"}
fig, ax = axes(5.4)
polys, fills = [], []
for file in sorted((GEO / "adm2").glob("*.json")):
    for area, poly in rings(file):
        polys.append(np.array(poly[0])); fills.append(colour[labels[area]])
ax.add_collection(PolyCollection(polys, facecolors=fills, edgecolors="white", linewidths=.12))
ax.add_collection(LineCollection(LINES, colors="#494b31", linewidths=.45))
ax.set_aspect("equal"); fig.savefig(OUT / "map-reliability.png", dpi=400, transparent=True)
