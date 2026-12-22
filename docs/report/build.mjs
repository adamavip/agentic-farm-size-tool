// Builds the designed technical report. Run: npm install, then npm run build (needs Microsoft Edge).
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PDFDict, PDFDocument, PDFHexString, PDFName } from "pdf-lib";

const TITLE = "Farm Size Assistant";
const SUBTITLE = "An agentic system for planning with farm size maps of sub-Saharan Africa";
const OUT = "Farm-Size-Assistant-technical-report.pdf";

const here = new URL(".", import.meta.url);
const read = (f) => readFileSync(new URL(f, here), "utf8");
const icons = read("../../frontend/public/brand/icons.svg");
const icon = (id) => `<svg viewBox="${icons.match(new RegExp(`id="${id}" viewBox="([^"]+)"`))[1]}" aria-hidden="true"><use href="#${id}"/></svg>`;
const mark = read("assets/wheat.svg").replace("<svg", '<svg class="mark" aria-hidden="true"');
const pill = (kind, text) => `<span class="pill ${kind}">${icon({ yes: "check", ready: "clock", no: "close" }[kind])}${text}</span>`;
const table = (caption, head, rows, cls = []) => `<table><caption>${caption}</caption><thead><tr>${head.map((h, i) => `<th scope="col" class="${cls[i] ?? ""}">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td class="${cls[i] ?? ""}">${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
const RAMP = ["#b9f2e2", "#7fe3c8", "#3ccfa8", "#00b389", "#008c6b", "#06604b", "#02221a"];
const legend = (breaks, text) => `<div class="legend" aria-hidden="true">${RAMP.map((c, i) => `<i style="background:${c}">${i < 6 ? `<span>${breaks[i]}</span>` : ""}</i>`).join("")}</div><p>${text}</p>`;
const h2 = (n) => `<h2 id="s${n}"><span class="n">Section ${n}</span>${SECTIONS[n - 1][0]}</h2>`;

const SECTIONS = [
  ["The request and what exists", "What was asked for, and what exists?", "Four of the eight parts are in place. Two services are missing."],
  ["The evidence", "Where do the figures come from?", "Published maps of 55,827 cells, each about 10 km wide."],
  ["Architecture", "How do the parts fit together?", "Evidence feeds a service, which produces five outputs."],
  ["From question to answer", "How is a figure kept honest?", "The server inserts each figure from the tool that produced it."],
  ["Tools and partner access", "What can partners connect to?", "12 read-only tools over the Model Context Protocol (MCP)."],
  ["Tests and results", "Does it calculate correctly?", "Yes for the arithmetic. Answer quality is not yet measured."],
  ["Limits", "When should it not be used?", "For single villages, and with care in many small districts."],
  ["What is left before release", "What has to happen before partners can use it?", "Six steps, listed in order."],
];
const STAGES = [["Request", "#494b31", [1]], ["Data", "#746d45", [2]], ["System", "#033529", [3, 4, 5]], ["Checks", "#06604b", [6, 7]], ["Release", "#494b31", [8]]];

// Survey against maps: share of farms under 0.5 ha, in percent (country, map, survey).
const SURVEY = [["Rwanda", 73.5, 80.1], ["Malawi", 51.4, 51.7], ["Ethiopia", 41.2, 44.5], ["Guinea-Bissau", 40.9, 41.1], ["Uganda", 32.5, 29.3], ["Tanzania", 27.0, 26.3], ["Nigeria", 31.6, 26.2], ["Benin", 20.5, 24.9], ["Togo", 19.8, 21.4], ["Senegal", 11.2, 14.7], ["Ghana", 15.0, 13.9], ["Zambia", 13.8, 12.0], ["Côte d’Ivoire", 12.6, 8.9], ["Mali", 5.7, 8.7], ["Niger", 6.9, 7.4], ["Burkina Faso", 6.7, 6.5]];
const chart = () => {
  const x = (v) => 96 + v * 3.35, y = (i) => 34 + i * 17.2, end = y(16) - 6;
  const f = (v) => v.toFixed(1), gap = (m, s) => { const d = Math.round((m - s) * 10) / 10; return (d < 0 ? "−" : "+") + f(Math.abs(d)); };
  return `<svg viewBox="0 0 500 ${end + 18}" style="width:100%;display:block" role="img" aria-label="Share of farms under 0.5 ha in 16 countries, from the maps and from the surveys. The gap is largest in Rwanda, where the maps are 6.6 points lower, and Nigeria, where they are 5.4 points higher." font-family="Noto Sans" font-size="8.4" fill="#1e1d1d">
  ${[0, 20, 40, 60, 80].map((t) => `<path d="M${x(t)} 24V${end}" stroke="#dcd8c4" stroke-width=".7"/><text x="${x(t)}" y="${end + 11}" text-anchor="middle" fill="#5c5c5c" font-size="7.6">${t}%</text>`).join("")}
  <g font-weight="600" font-size="7.8" fill="#033529"><circle cx="99" cy="11" r="3" fill="#008c6b"/><text x="106" y="14">Maps</text><path d="M145 5l6 6-6 6-6-6z" fill="#fff" stroke="#b8791a" stroke-width="1.6"/><text x="157" y="14">Surveys</text><text x="425" y="14" text-anchor="end">Maps</text><text x="462" y="14" text-anchor="end">Surveys</text><text x="498" y="14" text-anchor="end">Gap</text></g>
  ${SURVEY.map(([c, m, s], i) => { const big = Math.abs(m - s) > 5; return `<g><text x="88" y="${y(i) + 3}" text-anchor="end" ${big ? 'font-weight="700"' : ""}>${c}</text><path d="M${x(m)} ${y(i)}H${x(s)}" stroke="#a8a07d" stroke-width="1.8"/><path d="M${x(s)} ${y(i) - 6}l6 6-6 6-6-6z" fill="#fff" stroke="#b8791a" stroke-width="1.6"/><circle cx="${x(m)}" cy="${y(i)}" r="3" fill="#008c6b"/><text x="425" y="${y(i) + 3}" text-anchor="end">${f(m)}</text><text x="462" y="${y(i) + 3}" text-anchor="end">${f(s)}</text><text x="498" y="${y(i) + 3}" text-anchor="end" ${big ? 'font-weight="700"' : ""}>${gap(m, s)}</text></g>`; }).join("")}</svg>`;
};

const ABOUT = "The CGIAR Sustainable Farming Science Program aims to address key challenges in agri-food systems by fostering efficient production of nutritious foods and safeguarding the environment to create fair employment opportunities, while simultaneously tackling climate change, soil degradation, pests, diseases, and desertification.";
const FIGS = [["Figure 1", "Three maps the assistant reads"], ["Figure 2", "Architecture"], ["Figure 3", "The map panel, showing Dedza"], ["Figure 4", "A brief for Dedza, Malawi"], ["Figure 5", "Maps and surveys compared"], ["Figure 6", "Reliability of district figures"]];
const TABS = [["Table 1", "The request, part by part"], ["Table 2", "Inputs"], ["Table 3", "Totals from the maps and the paper"], ["Table 4", "What each part is built with"], ["Table 5", "Limits on use and cost"], ["Table 6", "The 12 tools"], ["Table 7", "Checks on the calculations"], ["Table 8", "Areas by reliability label"]];
const cap = (id, text) => `<b id="${id.replace(" ", "").toLowerCase()}">${id}.</b> ${text}`;

const P = []; // each entry: { cls, html, bare }
const add = (html, o = {}) => P.push({ html, ...o });

add(`<div class="seeds"></div><div class="panel"><img src="assets/map-cover.png" alt="Map of sub-Saharan Africa showing median farm size. The smallest farms are in Ethiopia, Rwanda, Burundi, Malawi and south-east Nigeria."><p>Median farm size in cells of about 10 km. The brightest cells have the smallest farms. Data: Hougni et al. (2026).</p></div>
<img class="lock" src="assets/logo.png" alt="CGIAR Sustainable Farming">
<div class="text"><p class="kind">Technical report</p><h1>${TITLE}</h1><p class="sub">${SUBTITLE}</p></div>
<div class="by"><b>Adama Ndour</b><br>CIMMYT<br>December 2026</div>`, { cls: "cover", bare: true });

add(`<h3 style="margin-top:0">Suggested citation</h3><p>Ndour, A. 2026. ${TITLE}: ${SUBTITLE[0].toLowerCase()}${SUBTITLE.slice(1)}. Technical report. CGIAR Sustainable Farming Science Program.</p>
<h3>What this report covers</h3><p>It describes a working demonstration as it stood on 22 December 2026: what it does, how it was built, how it was checked and what is left before partners can use it.</p>
<h3>Source of the farm figures</h3><p>All farm figures come from the maps published with Hougni et al. (2026) in <i>Nature Food</i>, <a href="https://doi.org/10.1038/s43016-026-01474-2">doi.org/10.1038/s43016-026-01474-2</a>. The maps are at <a href="https://doi.org/10.5281/zenodo.19547104">doi.org/10.5281/zenodo.19547104</a>.</p>
<h3>Maps and figures</h3><p>The maps in this report were drawn from the published data, with boundaries from geoBoundaries. Boundaries are shown for orientation and express no opinion on the legal status of any territory. The architecture figure was drawn with Google Gemini and edited afterwards. Screenshots show the assistant running on a local computer; their base map is by Mapbox, with data from OpenStreetMap.</p>
<h3>Use of generative AI</h3><p>The assistant runs on Claude, a language model made by Anthropic. Claude was also used to write the software and to draft this report.</p>
<h3>Disclaimer</h3><p>This report has not been peer reviewed. Any opinions stated here are those of the author and do not necessarily reflect the policies or opinions of CGIAR, its Research Centers, funders or partners.</p>
<h3>Licence</h3><p>This report is licensed for use under the <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 International License (CC BY 4.0)</a>. The licence does not cover the logos and brand patterns, the geoBoundaries boundary data and Mapbox base map, which keep their own terms, or the software described here.</p>
<h3>Keywords</h3><p>Farm size; smallholders; sub-Saharan Africa; agentic systems; large language models; Model Context Protocol; advisory services</p>
<div class="about"><img class="lk" src="assets/logo-compact.png" alt="CGIAR Sustainable Farming"><div class="tx"><h3>About the CGIAR Sustainable Farming Science Program</h3><p>${ABOUT}</p></div>${mark}</div>`, { cls: "imprint", bare: true });

add((at) => `<h2 id="contents">Contents</h2><nav class="toc">
<a href="#summary"><span class="n"></span>Summary<span class="p">${at("summary")}</span></a><a href="#blueprint"><span class="n"></span>Blueprint of this report<span class="p">${at("blueprint")}</span></a>
${SECTIONS.map(([t], i) => `<a href="#s${i + 1}"><span class="n">${i + 1}</span>${t}<span class="p">${at(`s${i + 1}`)}</span></a>`).join("")}
<a href="#references"><span class="n"></span>References<span class="p">${at("references")}</span></a></nav>
<div class="cols">${[["Figures", FIGS], ["Tables", TABS]].map(([t, l]) => `<div><h3>${t}</h3><nav class="toc small">${l.map(([id, n]) => { const k = id.replace(" ", "").toLowerCase(); return `<a href="#${k}"><span class="n">${id}</span>${n}<span class="p">${at(k)}</span></a>`; }).join("")}</nav></div>`).join("")}</div>`);

add(`<h2 id="summary">Summary</h2>
<p class="lead">The Farm Size Assistant is a working agentic system that answers planning questions about farms in sub-Saharan Africa. It runs on a local computer and is not yet open to partners.</p>
<p>A user asks how many farms there are in a place, how large they are, or where a group of farms is concentrated. The reply links its figures to their source, and for planning questions it comes with a printable brief.</p>
<div class="stats"><div><b>12</b>read-only tools, shared by the assistant and partners’ own systems</div><div><b>4,505</b>districts in 44 countries that can be looked up by name</div><div><b>55,827</b>map cells, each about 10 km wide</div><div><b>4 of 8</b>requested parts in place</div></div>
<p>All farm figures come from the maps published with Hougni et al. (2026). A language model, Claude, reads the question and writes the text. Twelve read-only tools do the arithmetic. Partners’ own AI assistants can call the same tools through the Model Context Protocol (MCP).</p>
<div class="note"><h3>What is missing</h3><p>Two services named in the capability statement do not exist here: fertilizer optimization and agro-climate advice. The maps hold no data for either, so each needs a partner service to be connected.</p></div>
<div class="note" style="border-color:var(--green);background:var(--mist)"><h3>What has been checked</h3><p>The calculations were correct in every check run so far, including five areas recalculated separately from the raw maps. The quality of the assistant’s answers has only been checked by hand, on a small set of questions. A test of 30 questions is planned but has not been run.</p></div>`);

add((at) => `<h2 id="blueprint">Blueprint of this report</h2><p>The sections follow the path of a figure: from the request, to the data, through the system, to the checks and what remains before release.</p>
<div class="blue">${STAGES.map(([t, c, ns]) => `<div class="stage"><div class="tag" style="background:${c}">${t}</div><div>${ns.map((n) => { const [s, q, a] = SECTIONS[n - 1]; return `<a class="step" href="#s${n}"><span class="dot">${n}</span><span><b>${s}</b><em>${q}</em><span class="a">${a}</span></span><span class="p">p. ${at(`s${n}`)}</span></a>`; }).join("")}</div></div>`).join("")}</div>`);

add(`${h2(1)}<p>The capability statement asks for “agentic advisory stacks” that combine language models and MCP orchestration with a fertilizer optimization service, an agro-climate advisory service, a documented script repository and journal papers, all made available to partners.</p>
${table(cap("Table 1", "The request, part by part"), ["Part requested", "Status", "What exists today"], [
  ["Language model assistant", pill("yes", "In place"), "A chat that finds the place, runs the tools and writes a brief"],
  ["MCP orchestration", pill("yes", "In place"), "An MCP endpoint with the same 12 tools the assistant uses"],
  ["Supporting services", pill("yes", "In place"), "Farm counts, district ranking, scenarios, survey sampling and an interactive map"],
  ["Journal paper", pill("yes", "In place"), "Hougni et al. (2026), which supplies the evidence. No paper on the assistant itself"],
  ["Script repository", pill("ready", "Ready to publish"), "Code, documentation and data scripts are in one project folder, not yet on GitHub"],
  ["Fertilizer optimization", pill("no", "Missing"), "The scenario tool multiplies a rate the user supplies. It does not recommend one"],
  ["Agro-climate advice", pill("no", "Missing"), "Only long-term average rainfall and maize potential are available. There is no forecast"],
  ["Available to partners", pill("no", "Not yet"), "Waiting for the release steps in section 8"],
])}
<h3>Four planning questions</h3><p>The assistant was designed around four questions that come up when a programme is planned.</p>
<div class="cards">${[["account", "Sizing a programme", "How many farms fit a description in an area", "We are planning a programme for farms under 0.5 ha in Dedza, Malawi. How many are there?"], ["pin", "Targeting an intervention", "Where those farms are concentrated", "Which districts in Malawi have the most farms under 0.5 ha?"], ["filter", "Calibrating a product", "Whether a seed pack or machine suits the farm sizes there", "Would a seed pack for 0.25 ha or for 0.5 ha suit more farms in Arsi, Ethiopia?"], ["search", "Designing a survey", "Where to sample and how many households to visit", "Help me plan a survey of farms under 1 ha in Oromia, Ethiopia."]].map(([i, t, d, q]) => `<div class="card"><div class="top">${icon(i)}${t}</div><p>${d}</p><q>${q}</q></div>`).join("")}</div>`);

const land = "Grey: no farms on the maps.";
add(`${h2(2)}<p>Hougni et al. trained random forest models on nearly 180,000 farm records from household surveys in 16 countries. The models predict farm size for grid cells of about 10 km across sub-Saharan Africa. For each cell the authors published 100 percentiles of farm size and an estimated number of farms, which is cropland divided by the predicted mean farm size.</p>
<figure><div class="maps"><div><p class="maptitle">Median farm size</p><img src="assets/map-median.png" alt="Map of median farm size. Medians below 0.5 ha appear in Ethiopia, Rwanda, Burundi, Malawi and south-east Nigeria; medians above 2.5 ha appear across the Sahel.">${legend([0.25, 0.5, 0.75, 1, 1.5, 2.5], `Hectares. ${land}`)}</div>
<div><p class="maptitle">Number of farms</p><img src="assets/map-farms.png" alt="Map of the estimated number of farms in each cell, highest in the Ethiopian highlands, around Lake Victoria, in Malawi and in Nigeria.">${legend([100, 250, 500, "1,000", "2,500", "5,000"], "Farms in each 10 km cell")}
<p class="maptitle" style="margin-top:5mm">Farms under 0.5 ha</p><img src="assets/map-half.png" alt="Map of the share of farms under 0.5 ha in each cell, highest in Rwanda, Burundi, Malawi, Ethiopia and south-east Nigeria.">${legend([5, 10, 20, 30, 45, 60], "Percent of the farms in each cell")}</div></div>
<figcaption>${cap("Figure 1", "Three maps the assistant reads. Drawn from the data published with Hougni et al. (2026); boundaries from geoBoundaries.")}</figcaption></figure>
<h3>How the data is prepared</h3><p>Two Python scripts prepare the data. The first downloads the files and verifies the maps. The second works out how much of each cell lies in each district, so a cell on a border is shared between its neighbours. District totals therefore add up to country totals.</p><p>The household survey records are neither used by the app nor included in the repository.</p>`);

add(`<div style="margin-top:-3mm">${table(cap("Table 2", "Inputs"), ["Input", "Content", "Source"], [["Farm size and farm number maps", "55,827 cells, 100 percentiles each", "Zenodo 19547104"], ["Context layers", "Cropland, population, cattle, rainfall, maize potential, travel time to town", "Published with the maps"], ["Boundaries", "44 countries, 580 regions, 4,505 districts", "geoBoundaries, release 6"], ["Survey benchmarks", "One summary row for each of 16 countries", "Table 1 of the paper"]])}</div>
<h3>The maps add up to more farms than the paper reports</h3>
${table(cap("Table 3", "Totals for sub-Saharan Africa, from the maps and the paper"), ["Sub-Saharan Africa", "Added up from the maps", "Printed in the paper"], [["Farms", "80.7 million", "nearly 75 million"], ["Farms under 0.5 ha", "25.4 million", "nearly 24 million"], ["Median farm size", "0.93 ha", "0.9 ha"], ["Mean farm size", "1.7 ha", "1.7 ha"]], ["", "num", "num"])}
<p class="gap">The farm total is 7.6% higher, and we do not know why. Shares and typical sizes agree closely. For the whole region the assistant quotes the paper’s total with its range of 49 to 131 million, and says that the maps add up to more.</p>
<div class="note"><h3>To settle before release</h3><p>The paper’s authors should be asked about the gap. It is the first step in section 8.</p></div>`);

add(`<h2 id="s3" style="margin-bottom:2mm"><span class="n">Section 3</span>Architecture</h2><figure style="margin-top:0"><img style="width:234mm" src="assets/architecture.jpg" alt="Architecture in three panels. Evidence: farm size maps, boundaries, context layers and survey results. Service: find the place, run the 12 farm tools, trace every figure, write the brief, ask before scenarios and apply daily limits, with Claude in the centre. Outputs: sourced answer, one-page brief, farm size map, survey sample and MCP endpoint."><figcaption>${cap("Figure 2", "Architecture of the Farm Size Assistant. Drawn with Google Gemini, with colours edited afterwards. The small maps are illustrations, not data.")}</figcaption></figure>`, { cls: "wide" });

add(`<p class="lead">The system has three stages: evidence, service and outputs. The chat, the map and the MCP endpoint all run the same calculations, so they give the same figures for the same area.</p>
<p>Claude sits in the middle of the service stage. It chooses which tools to run and writes the text, while the tools hold the data and do the sums. The map panel and the MCP endpoint do not call Claude at all, so the map keeps working when the assistant is switched off.</p>
<div class="gap"></div>${table(cap("Table 4", "What each part is built with, and where it is in the project folder"), ["Part", "Built with", "Folder"], [["Data preparation", "Python, rasterio, shapely", "<code>data-pipeline</code>"], ["Farm calculations and tools", "TypeScript", "<code>frontend/lib/farm</code>"], ["Assistant", "Claude Opus 5.6 through Vercel AI Gateway, Vercel AI SDK", "<code>frontend/lib/agent</code>"], ["Limits and storage", "Upstash Redis when deployed, computer memory in the local demo", "<code>frontend/lib/server</code>"], ["Chat, MCP and map services", "Next.js", "<code>frontend/app/api</code>"], ["Map, chat and brief", "React, Mapbox", "<code>frontend/components</code>"]])}
<p class="gap">The prepared data is stored as compact files next to the code. There is no database of farm data to run or maintain.</p>
<figure><div class="shot" style="width:150mm"><img src="assets/screen-map.jpg" alt="Screenshot of the assistant. The map shows Dedza district outlined, with a card giving 357,000 farms, a median size of 0.47 ha and 53% of farms under 0.5 ha. The chat is on the right."></div><figcaption>${cap("Figure 3", "The map panel, showing Dedza. Clicking a district opens a card with its farm sizes and reliability label, without calling the language model. Base map: Mapbox, OpenStreetMap.")}</figcaption></figure>`);

add(`${h2(4)}<p>The model is told never to type a result. It writes the identifier of a figure, and the server replaces it with the value and source returned by a tool.</p>
<div class="swap"><div>The model writes<b>{{MWI-2-6/farms}}</b></div>${icon("arrow-long-right")}<div>The reader sees<b>357,000 farms</b></div></div>
<h3>One question, step by step</h3><p>A question about farms under 0.5 ha in Dedza, Malawi, goes through these steps:</p>
<ol class="path"><li>The assistant finds the district in the boundary list. If several places share the name, it asks which one is meant.</li><li>It runs the tools it needs. Here they return 357,000 farms on 196,000 ha of cropland.</li><li>It drafts the brief using figure identifiers. The server rejects a draft that contains a typed result, and the assistant must correct it.</li><li>The reader sees that 191,000 farms (53%) are under 0.5 ha and hold 28% of the cropland. Each figure shows its method and source.</li><li>The assistant asks whether the area and size group are right.</li><li>Scenarios and survey samples run only after the user has seen the assumptions and clicked yes.</li></ol>
<figure style="margin-top:2mm"><div class="shot" style="height:93mm"><img src="assets/screen-brief.jpg" alt="Screenshot of the brief for Dedza: 191,000 farms under 0.5 ha, 53% of all farms, holding 28% of cropland, with a bar chart, a reliability label and the list of steps the assistant took."></div><figcaption>${cap("Figure 4", "A brief for Dedza, Malawi. The steps the assistant took are listed on the right.")}</figcaption></figure>`);

add(`<h3 style="margin-top:0">What the checks do not cover</h3><p>In chat, a number that matches no tool result and nothing the user typed is removed before the text appears. These checks cover figures, not wording. The assistant can still misread a question or explain a correct figure badly.</p>
<h3>Limits on use and cost</h3>${table(cap("Table 5", "Limits on use and cost"), ["Limit", "Default"], [["Questions per visitor per day", "20"], ["Questions per conversation", "25"], ["Spending on the model per question", "USD 0.50, after which it must finish its answer"], ["Spending on the model per day", "USD 10, after which the assistant closes until midnight UTC"], ["MCP calls per visitor per day", "500"]])}
<p class="gap">In tests, a planning question with a brief cost about USD 0.07.</p>
<h3>Privacy</h3><p>There are no user accounts. Conversations are kept on the server for 24 hours after the last question. Internet addresses are turned into a code that changes daily and are not stored. Questions pass through Vercel to Anthropic, which may keep them for up to 30 days for safety checks.</p>`);

add(`${h2(5)}<p>Partners can connect their own AI assistant to the 12 tools by adding one web address, the site’s address followed by <code>/api/mcp</code>. No key is needed, and the tools only read data.</p>
<div class="gap"></div>${table(cap("Table 6", "The 12 tools, by purpose"), ["Purpose", "Tools", "What they return"], [["Find a place", "<code>resolve_place</code><br><code>places_near</code>", "The area identifier the other tools need"], ["Define an area", "<code>circle_area</code><br><code>travel_time_area</code>", "An area within a distance or travel time of a point"], ["Count and compare farms", "<code>farm_profile</code><br><code>farms_by_size</code><br><code>rank_areas</code><br><code>compare_areas</code>", "Farm numbers, sizes and shares, with districts or countries ranked"], ["Describe the setting", "<code>area_context</code>", "Rainfall, travel time, population, cattle and maize potential"], ["Plan", "<code>scenario</code><br><code>sampling_frame</code>", "Farms reached, quantities and costs; survey clusters and margin of error"], ["Judge trust", "<code>reliability</code>", "A label with its reasons, and the survey comparison where one exists"]])}
<p class="gap">Every figure returned over MCP carries its value, unit, method and source.</p>
<div class="note"><h3>Two safeguards stay behind</h3><p>Two safeguards from section 4 belong to our chat and do not travel with the tools: the removal of unsourced numbers, and the confirmation before scenarios and samples. A partner’s assistant has to provide its own.</p></div>`);

add(`${h2(6)}<p>The calculations are correct in every check run so far. The quality of the assistant’s answers has only been checked by hand, on a small set of journeys.</p>
<h3>Calculations</h3><p>All 75 automated tests pass. They cover the calculations, place finding, figure sourcing and usage limits.</p>
${table(cap("Table 7", "Checks on the calculations"), ["Check", "Result"], [["Five areas recalculated separately from the raw maps (Dedza, Lilongwe, Oromia, Arsi, Kano)", "Farm counts within 1.5%, shares within 0.5 points, medians within 0.01 ha"], ["Farms under 1 ha in five countries, against the paper’s Extended Data Fig. 6", "Within 5%"], ["Districts added up to regions, countries and the whole map", "They match"], ["Figures for Dedza returned over MCP, against the app", "Identical"]])}
<h3>The assistant</h3><p>We ran complete journeys for Malawi and Ethiopia, a regional total, a question in French, a question outside its scope, a refused scenario and a printed brief. All worked after fixes.</p>
<div class="note"><h3>Not yet measured</h3><p>A set of 30 test questions has been planned but not run, so there is no measured rate of correct answers yet. The usage limits have been tested against a stand-in for the Redis store, not the real service.</p></div>`);

add(`<h3 style="margin-top:0">Maps compared with surveys</h3><p>The average gap in Figure 5 is 2.5 points. The surveys helped train the maps, so this shows consistency and is not independent proof. The paper reports that its model explained 50% of the variation in farm size between individual farms, using data held back from training.</p>
<figure><p class="maptitle">Maps and surveys agree within 5 points in 14 of 16 countries</p><p style="font-size:8.2pt;color:var(--muted);margin:0 0 2mm">Farms under 0.5 ha, percent of all farms. Gap in percentage points. Bold: gap above 5 points</p>${chart()}<figcaption>${cap("Figure 5", "Maps and surveys compared. Surveys: Table 1 of Hougni et al. (2026). Maps: the assistant’s reliability tool, 22 December 2026.")}</figcaption></figure>`);

add(`${h2(7)}<p>The maps suit planning for a country, a region or a large district. They cannot describe a single farm or village, land ownership, crops grown, yields, incomes or change over time.</p>
<p>Each area carries a reliability label. The labels are this tool’s own rule, not a result of the paper. An area is marked down when no survey covered its country, when it spans few map cells, or when the paper names it as a weak spot.</p>
<figure><img src="assets/map-reliability.png" style="width:90mm;margin:auto" alt="Map of districts by reliability label. Stronger districts are mostly in Ethiopia, Tanzania and parts of West Africa. South Africa and most of Madagascar are weak."><figcaption>${cap("Figure 6", "Reliability of district figures. Drawn from the assistant’s own labels; boundaries from geoBoundaries.")}</figcaption></figure>
${table(cap("Table 8", "Areas by reliability label"), ["Label", "Countries", "Districts"], [['<span class="key" style="background:#06604b"></span>Stronger', "16", "347"], ['<span class="key" style="background:#3ccfa8"></span>Moderate', "24", "1,008"], ['<span class="key" style="background:#d9cfa3"></span>Weak', "2 (Liberia, South Africa)", "2,158"], ['<span class="key" style="background:#ecece8"></span>No farms on the maps', "2 (Djibouti, Equatorial Guinea)", "992"]], ["", "", "num"])}
<p class="gap"><b>Of the 3,513 districts with farms on the maps, 61% are rated weak.</b> Users working at district level should read the label before the figure.</p>
<h3 style="margin-top:5mm">Limits that come from the paper</h3><ul class="plain"><li>Medium and large commercial farms are probably under-represented, because household surveys rarely include them.</li><li>The number of farms depends strongly on the cropland map used. Farm sizes do not.</li><li>The maps probably miss the very small farms around Kano in Nigeria, and overstate farm numbers in South Africa.</li></ul>`);

add(`${h2(8)}<p>Six steps remain before partners can use the assistant.</p>
<ol class="todo">${[["Ask the paper’s authors about the farm total", "The maps add up to 80.7 million farms, while the text says nearly 75 million."], ["Run the 30 test questions", "They cost about USD 2. Fix what fails."], ["Choose a licence and publish the repository", "The code goes on GitHub."], ["Deploy a private preview", "On Vercel with a Redis store, to confirm that the daily limits count correctly."], ["Protect the keys", "Set a separate budget on the AI key and restrict the public map token to the site’s address."], ["Confirm the use of the logo", "The CGIAR Sustainable Farming logo needs a yes from CGIAR communications."]].map(([a, b]) => `<li><span><b>${a}</b>${b}</span></li>`).join("")}</ol>
<p class="gap">The licence step needs care with the boundary files. Terms differ by country, and some require changed versions to be shared under the same licence.</p>
<div class="note" style="border-color:var(--green);background:var(--mist)"><h3>The two missing services</h3><p>Fertilizer optimization and agro-climate advice need a decision on which existing services to connect. Both could be added as further MCP tools, with the farm size figures supplying the number of farms and the land area. Until then, the assistant tells users that it cannot give fertilizer rates or weather advice.</p></div>
<h2 id="references" style="font-size:16pt;margin:8mm 0 1mm">References</h2><ul class="plain"><li>Hougni, D.-G. J. M., Chamberlin, J., Hijmans, R. J., Baudron, F., Giller, K. E. and Silva, J. V. (2026). A third of sub-Saharan Africa’s smallholders cultivate less than half a hectare of land. <i>Nature Food</i> 7, 1322–1332. <a href="https://doi.org/10.1038/s43016-026-01474-2">doi.org/10.1038/s43016-026-01474-2</a></li><li>Maps published with the paper: <a href="https://doi.org/10.5281/zenodo.19547104">doi.org/10.5281/zenodo.19547104</a></li><li>The authors’ analysis scripts, as listed in the paper: <a href="https://github.com/shadowhgni/farm_size_analysis">github.com/shadowhgni/farm_size_analysis</a></li><li>Boundaries: <a href="https://www.geoboundaries.org">geoboundaries.org</a></li></ul>
<h3>Project documentation</h3><p>Setup instructions are in <code>README.md</code> in the project folder, and every tool input is described in <code>docs/tools.md</code>.</p>`);

add(`<div class="top"></div><div class="body">${mark}<h2>About the CGIAR Sustainable Farming Science Program</h2><p>${ABOUT}</p><p style="margin-top:6mm">Learn more: <a href="https://www.cgiar.org/sustainable-farming">cgiar.org/sustainable-farming</a></p></div><div class="logos"><img src="assets/logo.png" alt="CGIAR Sustainable Farming"><img src="assets/cimmyt-black.svg" alt="CIMMYT"></div>`, { cls: "back", bare: true });

const at = (id) => { const i = P.findIndex((p) => (typeof p.html === "string" ? p.html : p.html(() => 0)).includes(`id="${id}"`)); if (i < 0) throw new Error(`No page holds ${id}`); return i + 1; };
const pages = P.map((p, i) => { const body = typeof p.html === "function" ? p.html(at) : p.html; return p.bare ? `<section class="page ${p.cls}">${body}</section>` : `<section class="page inner ${p.cls ?? ""}"><div class="head"><span>${TITLE}</span><img src="assets/logo-compact.png" alt=""></div>${body}<div class="foot"><span>Technical report, December 2026</span><b>${i + 1}</b></div></section>`; });
writeFileSync(new URL("report.html", here), `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>${TITLE}: ${SUBTITLE[0].toLowerCase()}${SUBTITLE.slice(1)}</title><meta name="author" content="Adama Ndour"><link rel="stylesheet" href="style.css"></head><body><div style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">${icons}</div>${pages.join("\n")}</body></html>`);

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage();
await page.goto(new URL("report.html", here).href);
await page.evaluate(() => document.fonts.ready);
// Report pages whose content runs into the footer.
console.log(await page.evaluate(() => [...document.querySelectorAll(".page.inner")].map((p) => { const top = p.getBoundingClientRect().top, foot = p.querySelector(".foot").getBoundingClientRect().top - top; const kids = [...p.children].filter((c) => !c.matches(".head,.foot")); const end = Math.max(...kids.map((c) => c.getBoundingClientRect().bottom - top)); return `${p.querySelector(".foot b").textContent}: ${Math.round((foot - end) / 3.78)} mm free`; })));
await page.pdf({ path: fileURLToPath(new URL(OUT, here)), printBackground: true, preferCSSPageSize: true, tagged: true, outline: true });
await browser.close();
const pdf = await PDFDocument.load(readFileSync(new URL(OUT, here)));
pdf.setAuthor("Adama Ndour"); pdf.setSubject("Technical report, CGIAR Sustainable Farming Science Program. Licence: CC BY 4.0"); pdf.setLanguage("en-GB");
pdf.setKeywords(["farm size", "smallholders", "sub-Saharan Africa", "agentic systems", "large language models", "Model Context Protocol", "advisory services"]);
// Bookmarks lose the space where a heading breaks onto a new line.
for (const [, o] of pdf.context.enumerateIndirectObjects()) {
  const t = o instanceof PDFDict && o.has(PDFName.of("Parent")) && !o.has(PDFName.of("S")) ? o.lookup(PDFName.of("Title")) : undefined;
  if (t?.decodeText) o.set(PDFName.of("Title"), PDFHexString.fromText(t.decodeText().replace(/^Section (\d)\s*/, "$1. ").replace("ScienceProgram", "Science Program")));
}
writeFileSync(new URL(OUT, here), await pdf.save());
