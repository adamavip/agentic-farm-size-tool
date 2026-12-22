# Farm Size Assistant

Ask how many farms there are in sub-Saharan Africa, how large they are and where they lie. You get an answer with a source for every figure, a brief to print, and a map.

The figures come from the maps published with Hougni et al., *Nature Food* 7, 1322-1332 (2026): [paper](https://doi.org/10.1038/s43016-026-01474-2), [maps on Zenodo](https://doi.org/10.5281/zenodo.19547104).

It has three ways in, and all three use the same calculations:

- **The assistant**: a chat that finds the place, runs the numbers, writes a brief and asks before it runs a scenario or draws a survey sample.
- **The map**: click a district to see its figures. This uses no AI.
- **The MCP endpoint**, `/api/mcp`: partners can use the same 12 tools from their own AI assistant. See [docs/tools.md](docs/tools.md).
- **The technical report**, [docs/report/Farm-Size-Assistant-technical-report.pdf](docs/report/Farm-Size-Assistant-technical-report.pdf). To rebuild it, run `npm install` and `npm run build` in `docs/report` (needs Microsoft Edge). `maps.py` redraws its maps from the published rasters.

## Run it on your computer

You need Node.js 22 or later, a [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) key and a [Mapbox](https://account.mapbox.com) token. The prepared map data is already in `frontend/data`, so Python is not needed.

1. Create `frontend/.env` with the settings below. Git ignores this file.
2. Install and start:

   ```
   cd frontend
   npm install
   npm run dev
   ```

3. Open http://localhost:3000.

| Setting | Needed | What it is for |
|---|---|---|
| `AI_GATEWAY_API_KEY` | yes | Claude, through Vercel AI Gateway. Secret. |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | yes | The background map. Every visitor can see it, so limit it to your web address in Mapbox. |
| `MAPBOX_ACCESS_TOKEN` | yes | Place search and travel-time areas, used on the server only. |
| `QUESTIONS_PER_VISITOR_PER_DAY` | no | Default 20. |
| `SPEND_PER_DAY_USD` | no | Default 10. The assistant closes until midnight UTC once this is spent. |
| `MCP_CALLS_PER_VISITOR_PER_DAY` | no | Default 500. |
| `ASSISTANT_OFF` | no | Set to `1` to switch the assistant off. The map keeps working. |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | on Vercel | Upstash Redis, which holds conversations for 24 hours and the daily counters. `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` also work. |

Checks, from `frontend`: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Put it on Vercel

1. Import the repository and set the root directory to `frontend`.
2. Add an Upstash Redis store from the Vercel Marketplace. Without one, the assistant and the MCP endpoint refuse to run on Vercel, because the daily limits would not hold.
3. Add the settings above. Give the AI key its own budget in the Gateway settings as a second safety net.
4. Limit the public Mapbox token to your web address.

Before you open it to the public:

- The Redis code has only been tested against a stand-in, so ask a few questions on a preview deployment first and check that the limits count.
- The daily limit is per internet address. People who share one, such as an office, share the 20 questions.
- Confirm the use of the CGIAR Sustainable Farming logo and pattern, and ask for the vector file of the logo, with CGIAR communications.

A planning question with a brief cost about USD 0.07 in tests in December 2026.

## How it keeps figures honest

- The AI does not type results. It writes a figure's id, such as `{{MWI-2-6/farms}}`, and the server puts in the value from the tool that produced it.
- A number with no source is removed from chat. A brief that contains one is rejected and sent back.
- The conversation is kept on the server. The browser sends only the new question, so tool results cannot be faked.
- Each area has a reliability label, based on whether a survey covered the country and on the weak spots the paper names.

## What it cannot do

- The published maps add up to 80.7 million farms. The paper prints about 75 million. The app shows both, and the reason is not known.
- The published range (49 to 131 million) is for the whole region. There is none for a country or district.
- Map cells are about 10 km wide. They do not describe single farms or villages, land ownership, crops, yields, incomes, or change over time.
- It gives no fertiliser rates and no weather or climate advice. For those, other services would have to be connected.

## Where things are

| Folder | What it holds |
|---|---|
| `data-pipeline` | Python that downloads and prepares the maps |
| `frontend/data` | Prepared data that the server reads |
| `frontend/lib/farm` | The calculations and the 12 tools |
| `frontend/lib/agent` | The assistant: instructions, figure check, brief |
| `frontend/lib/server` | Limits and storage |
| `frontend/app/api` | `chat`, `mcp` and `area` |
| `frontend/components` | Map, chat, brief |
| `frontend/tests` | Tests |

## Rebuild the data

Only needed if the maps change. From the project folder:

```
python -m pip install -r data-pipeline/requirements.txt
python data-pipeline/download.py
python data-pipeline/prepare.py
```

The first script downloads about 500 MB and verifies the maps. The second takes about half a minute, checks that districts add up to countries, and writes the results to `frontend/data/manifest.json`.

## Credits and licences

- Farm size maps and the layers published with them: Hougni et al. (2026), CC BY 4.0.
- Boundaries: [geoBoundaries](https://www.geoboundaries.org) release 6. Licences differ by country, and some are ODbL or CC BY-SA, which ask you to share changed versions of the boundaries under the same licence. The full list is on the About page and in `frontend/data/manifest.json`.
- Background map: Mapbox and OpenStreetMap.
- The CGIAR Sustainable Farming logo (taken from a [programme report on CGSpace](https://cgspace.cgiar.org/items/d055fa29-1c49-4844-b7dc-75163d0f091f)), the CGIAR icon and the pattern belong to CGIAR and are not covered by any licence of this code.
- The household survey records and the paper's PDF are not part of this repository and must not be added to it.

This code has no licence yet. Choose one before you share it with partners.
