# Tools

The assistant and the MCP endpoint use the same 12 tools. All of them only read data.

## Connect

Add your site's address followed by `/api/mcp` to your AI assistant as an MCP server (type: HTTP). On your own computer that is http://localhost:3000/api/mcp. No key is needed. Each internet address gets 500 calls a day.

For Claude Code:

```
claude mcp add --transport http farm-sizes http://localhost:3000/api/mcp
```

## Use

Start with `resolve_place` to turn a name into an area id, then pass that id to the other tools. Ids look like `SSA` (the whole region), `MWI` (a country) or `MWI-2-6` (a district).

Every figure comes back with its value, unit, a rounded form to quote (`display`), how it was worked out (`method`) and its source. Quote the rounded form, name the source, and pass on the reliability label.

## resolve_place

Find the area id for a country, region or district name. Always use this before a tool that needs an area id. If it returns several exact matches, ask which one is meant. If nothing matches, it searches for a town or village and returns the district it lies in.

| Input | Needed | Notes |
|---|---|---|
| `query` | yes | Place name only, such as "Dedza" or "Oromia". |
| `country` | no | Country name or ISO3 code, if known. |

## places_near

Find which area a longitude and latitude fall in, and the nearest named town.

| Input | Needed | Notes |
|---|---|---|
| `lon` | yes |  |
| `lat` | yes |  |

## farm_profile

The main facts on farms in one area: number of farms, cropland, median and mean size, spread, inequality, and the split by size class. Start here for most questions.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |

## farms_by_size

How many farms fall in a farm size range you choose, their share of all farms, and the share of cropland they hold.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |
| `min_ha` | no | Lower farm size in hectares, included. Default 0. |
| `max_ha` | yes | Upper farm size in hectares, not included. null for no upper limit. |

## rank_areas

Rank the regions or districts of a country (or all countries) by farms in a size range, by their share, by median farm size or by total farms. Use it to find where a target group is concentrated.

| Input | Needed | Notes |
|---|---|---|
| `within` | yes | Area to look inside: a country or region id, or "SSA". |
| `level` | yes | What to rank. Country only works within SSA. One of `country`, `region`, `district`. |
| `metric` | yes | One of `farms_in_range`, `share_in_range`, `median_ha`, `farms`. |
| `min_ha` | no | Lower farm size in hectares, included. Default 0. |
| `max_ha` | no | Upper farm size in hectares, not included. null for no upper limit. Default 0.5. |
| `order` | no | One of `highest`, `lowest`. Default "highest". |
| `limit` | no | Default 8. |
| `min_farms` | no | Leave out areas with fewer farms than this, where shares mean little. Default 5000. |

## compare_areas

Put two to five areas side by side on farm numbers, sizes and size classes.

| Input | Needed | Notes |
|---|---|---|
| `area_ids` | yes |  |
| `max_ha` | no | Upper farm size in hectares, not included. null for no upper limit. Default 0.5. |

## area_context

Rainfall, travel time to town, population density, cattle and rain-fed maize potential for an area. Averages, not forecasts.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |

## scenario

Work out farms reached, land covered, quantity and cost for a farm size range, from assumptions the person has given or agreed to: the share of farms reached, the rate per hectare and the price. Never invent these assumptions.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |
| `min_ha` | no | Lower farm size in hectares, included. Default 0. |
| `max_ha` | yes | Upper farm size in hectares, not included. null for no upper limit. |
| `reach_percent` | yes | Share of farms in the range that take part, as agreed with the person. |
| `rate_per_ha` | no | Quantity per hectare, such as 100. |
| `rate_unit` | no | Unit of the quantity, such as "kg of NPK". |
| `price_per_unit` | no |  |
| `currency` | no |  |

## sampling_frame

Choose survey clusters (10 km map cells) in an area, with a chance proportional to the number of farms in the size range, and work out the margin of error. The same seed gives the same clusters.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |
| `min_ha` | no | Lower farm size in hectares, included. Default 0. |
| `max_ha` | no | Upper farm size in hectares, not included. null for no upper limit. |
| `clusters` | no | Default 20. |
| `households_per_cluster` | no | Default 12. |
| `intra_cluster_correlation` | no | How alike farms in one cluster are. 0.1 is a common planning value. Default 0.1. |
| `seed` | no | Default 2026. |

## reliability

How far the maps can be trusted for an area, with a comparison against the household survey where the country has one.

| Input | Needed | Notes |
|---|---|---|
| `area_id` | yes | Area id from resolve_place, places_near or travel_time_area, such as "MWI-2-6". "SSA" is all of sub-Saharan Africa. |

## travel_time_area

Make an area from everywhere within 5 to 60 minutes of a point by road, for example around a depot or market. Returns an area id the other tools accept.

| Input | Needed | Notes |
|---|---|---|
| `lon` | yes |  |
| `lat` | yes |  |
| `minutes` | yes |  |
| `mode` | no | One of `driving`, `walking`, `cycling`. Default "driving". |

## circle_area

Make an area from everywhere within 1 to 300 km of a point in a straight line. Returns an area id the other tools accept.

| Input | Needed | Notes |
|---|---|---|
| `lon` | yes |  |
| `lat` | yes |  |
| `km` | yes |  |
