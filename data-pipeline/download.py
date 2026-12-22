"""Download the published inputs and verify them.

Farm size maps: Zenodo record 19547104 (CC BY 4.0), checked against the MD5
checksums that Zenodo publishes for the record.
Boundaries: geoBoundaries gbOpen, ADM0 to ADM2. The licence of every file is
written to raw/boundaries_v6/licences.json.

The household survey records in the Zenodo record are deliberately NOT
downloaded: the app only serves map-based aggregates.
"""

from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAW = Path(__file__).parent / "raw"
MAPS_DIR = Path(__file__).parent.parent / "data"  # maps already here are verified and reused
ZENODO = "https://zenodo.org/api/records/19547104/files/{name}/content"
MAPS = {
    "qrf_100quantiles_predictions_africa.tif": "42174d55b3b065099bd091145a692f9d",
    "nb_farms_per_grid_cell.tif": "36c014342204cef560261615b829260f",
    "rf_model_predictions_SSA.tif": "46b03fae619b339b36838ff1a49b9801",
    "gini.tif": "ddd7ca3b8539c6eb618d836ace815ce1",
    "stacked_rasters_africa.tif": "27b064ce56fa32727bb90ea9085793c2",
    "READ_ME.md": "65d868166d572ce4b214296597e6df3c",
}
BOUNDS = RAW / "boundaries_v6"
# geoBoundaries release 6, pinned to a commit. Do not switch to the "current"
# files without checking them: in December 2026 those had merged districts under
# wrong names (Malawi 16 instead of 28, Ethiopia 6 regions instead of 11).
BOUNDARIES = (
    "https://github.com/wmgeolab/geoBoundaries/raw/9469f09/releaseData/gbOpen/"
    "{iso}/{level}/geoBoundaries-{iso}-{level}"
)
# Mainland sub-Saharan Africa and Madagascar.
ISO3 = (
    "AGO BEN BWA BFA BDI CMR CAF TCD COG COD CIV DJI GNQ ERI SWZ ETH GAB GMB "
    "GHA GIN GNB KEN LSO LBR MDG MWI MLI MRT MOZ NAM NER NGA RWA SEN SLE SOM "
    "ZAF SSD SDN TZA TGO UGA ZMB ZWE"
).split()


def fetch(url: str, attempts: int = 3) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "farm-size-pipeline"})
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404 or attempt == attempts:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == attempts:
                raise
        time.sleep(2 * attempt)
    raise RuntimeError("unreachable")


def get_map(item: tuple[str, str]) -> str:
    name, expected = item
    target = MAPS_DIR / name
    if target.exists():
        # Never overwrite a file that is already there: it may be someone's own.
        if hashlib.md5(target.read_bytes()).hexdigest() != expected:
            raise ValueError(f"{target} differs from the published file; move it away and rerun")
    else:
        data = fetch(ZENODO.format(name=name))
        actual = hashlib.md5(data).hexdigest()
        if actual != expected:
            raise ValueError(f"{name}: checksum {actual}, expected {expected}")
        target.write_bytes(data)
    return f"{name}: {target.stat().st_size / 1e6:.1f} MB, checksum ok"


def get_boundary(item: tuple[str, str]) -> dict:
    iso, level = item
    target = BOUNDS / f"{iso}_{level}.geojson"
    meta_file = target.with_suffix(".meta.json")
    base = BOUNDARIES.format(iso=iso, level=level)
    if target.exists() and meta_file.exists():
        saved = json.loads(meta_file.read_text(encoding="utf-8"))
        if saved["url"] == f"{base}.geojson":
            return saved
    try:
        meta = json.loads(fetch(f"{base}-metaData.json"))
        geometry = fetch(f"{base}.geojson")
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return {"iso": iso, "level": level, "missing": True}
        raise
    units = len(json.loads(geometry)["features"])
    target.write_bytes(geometry)
    record = {
        "iso": iso,
        "level": level,
        "id": meta.get("boundaryID"),
        "year": meta.get("boundaryYearRepresented") or meta.get("boundaryYear"),
        "licence": meta.get("boundaryLicense"),
        "source": meta.get("boundarySource")
        or ", ".join(str(meta[k]) for k in ("boundarySource-1", "boundarySource-2") if meta.get(k)),
        "units": units,
        "units_in_metadata": int(float(meta.get("admUnitCount") or units)),
        "url": f"{base}.geojson",
    }
    meta_file.write_text(json.dumps(record), encoding="utf-8")
    return record


def main() -> None:
    MAPS_DIR.mkdir(exist_ok=True)
    BOUNDS.mkdir(parents=True, exist_ok=True)
    jobs = [(iso, level) for iso in ISO3 for level in ("ADM0", "ADM1", "ADM2")]
    with ThreadPoolExecutor(max_workers=6) as pool:
        maps = pool.map(get_map, MAPS.items())
        boundaries = list(pool.map(get_boundary, jobs))
        for line in maps:
            print(line)
    (BOUNDS / "licences.json").write_text(
        json.dumps(boundaries, indent=1), encoding="utf-8"
    )
    missing = [f"{b['iso']} {b['level']}" for b in boundaries if b.get("missing")]
    size = sum(f.stat().st_size for f in BOUNDS.glob("*.geojson")) / 1e6
    print(f"boundaries: {len(boundaries) - len(missing)} files, {size:.1f} MB")
    print("missing:", ", ".join(missing) or "none")
    print("count differs from metadata:", ", ".join(
        f"{b['iso']} {b['level']} {b['units']}/{b['units_in_metadata']}"
        for b in boundaries
        if not b.get("missing") and b["units"] != b["units_in_metadata"]) or "none")
    print("licences:", sorted({str(b.get("licence")) for b in boundaries if not b.get("missing")}))


if __name__ == "__main__":
    sys.exit(main())
