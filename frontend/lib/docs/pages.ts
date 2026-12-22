/**
 * The text of the docs pages. Each worked example was sent to the assistant on 22 December 2026,
 * and the answer shown is the one it gave. Templates are the same questions with the parts to replace in brackets.
 *
 * In any string: `code` is set in a code font, and {perDay}, {perChat}, {mcpPerDay} and {toolCount} are filled in from the settings.
 */
import type { FarmToolName } from "@/lib/farm/tools";

export type DocTool = FarmToolName | "write_brief";

export type DocPrompt = {
  kind: "template" | "example";
  /** A few words on what the prompt is for, shown after "Template" or "Worked example". */
  label?: string;
  text: string;
  /** What the assistant answered, in short. Worked examples only. */
  answer?: string;
};

export type DocSection = {
  title: string;
  paragraphs?: string[];
  list?: string[];
  steps?: string[];
  table?: { columns: string[]; rows: string[][] };
};

export type DocPage = {
  slug: string;
  group: (typeof DOC_GROUPS)[number];
  /** Short name for the side menu. */
  nav: string;
  title: string;
  summary: string;
  get: string;
  need: string;
  tools: DocTool[];
  uses?: string[];
  ask?: { intro: string; prompts: DocPrompt[] };
  outputs?: string[];
  sections?: DocSection[];
  note?: { title: string; text: string };
  dos?: string[];
  avoids?: string[];
  related: string[];
};

export const DOC_GROUPS = ["Getting started", "Questions and tools", "Results and connections"] as const;

export const DOC_PAGES: DocPage[] = [
  {
    slug: "first-question",
    group: "Getting started",
    nav: "First question",
    title: "Ask your first question",
    summary: "Go from a question to an answer you can check, a one-page brief and a map.",
    get: "A short answer with sourced figures, a brief you can print, and the area drawn on the map.",
    need: "A place in sub-Saharan Africa and a farm size group. There is no account to create.",
    tools: ["resolve_place", "farms_by_size", "reliability", "write_brief"],
    sections: [
      {
        title: "Steps",
        steps: [
          "Open the assistant. On a phone, choose Ask in the header.",
          "Pick one of the four examples, or type a question that names a place and a farm size.",
          "Watch the steps appear above the reply, such as Found the place and Counted farms. Each one is a tool the assistant ran. Open a step to see the exact values.",
          "Read the reply. Each figure is underlined. Hover over it, or tap it, to see what it measures, how it was worked out and where it comes from.",
          "For a planning question the assistant also writes a brief. Choose Open brief to read it, and Print or save as PDF to keep it.",
          "Answer the check at the end of the reply: is this the right area and size group? After that you can ask for a scenario or a survey sample.",
        ],
      },
    ],
    ask: {
      intro: "A first question needs two things: a place with its country, and a farm size in hectares.",
      prompts: [
        { kind: "template", text: "We are planning a program for farms under [size] ha in [district or region], [country]. How many are there?" },
        {
          kind: "example",
          text: "We are planning a program for farms under 0.5 ha in Dedza, Malawi. How many are there?",
          answer:
            "Dedza has about 191,000 farms under 0.5 ha, which is 53% of all its farms. The brief adds that they hold 28% of the district's cropland, and that the estimate is rated stronger because surveys from Malawi helped train the maps.",
        },
      ],
    },
    note: {
      title: "Limits",
      text: "You can ask {perDay} questions a day and {perChat} in one conversation. Choose New to start a fresh conversation. A conversation is kept for 24 hours after your last question.",
    },
    dos: ["Start from one of the four examples and change the place and the size.", "Click a district on the map to see its figures without asking a question."],
    avoids: ["Typing names, phone numbers or other personal details.", "Taking a figure as exact. These are modelled estimates, rounded for planning."],
    related: ["prompting", "count-farms", "answers-and-briefs"],
  },
  {
    slug: "prompting",
    group: "Getting started",
    nav: "Effective prompting",
    title: "Ask questions the assistant can answer",
    summary: "What to put in a question so that the right tools run on the right area and the right farms.",
    get: "Answers that fit your question the first time, with less to correct.",
    need: "A place name and a clear idea of which farms you mean.",
    tools: ["resolve_place", "farm_profile", "reliability"],
    sections: [
      {
        title: "Parts of a question",
        table: {
          columns: ["Part", "Why it matters", "Example"],
          rows: [
            ["Place", "Every figure is for an area: a country, a region, a district, or the land around a point", "`Dedza, Malawi`"],
            ["Farm size", "Sets which farms are counted. Sizes are hectares of cropped land", "`under 0.5 ha`, `between 0.5 and 2 ha`, `2 ha or more`"],
            ["Measure", "A count, a share, a typical size, a ranking or a comparison", "`how many`, `what share`, `median farm size`"],
            ["Level", "What a ranking lists", "`districts`, `regions`, `countries`"],
            ["Purpose", "A planning question gets a one-page brief. A quick fact gets a few sentences", "`We are planning a program for…`"],
            ["Assumptions", "A scenario needs them, and the assistant never picks them for you", "`20% take part, 100 kg per ha, USD 1.20 per kg`"],
          ],
        },
      },
      {
        title: "What the assistant covers",
        paragraphs: ["It answers from one source, the farm size maps of Hougni et al. (2026). A question outside the list below gets a short reply that says what the assistant can do instead."],
        list: [
          "The number of farms, the cropland and the typical farm size of an area.",
          "Farms under, over or between sizes you choose, with their share of farms and of cropland.",
          "Rankings of districts, regions or countries, and comparisons of up to five areas.",
          "Areas around a point: within a distance, or within a travel time by road.",
          "Average rainfall, travel time to town, population density, cattle and rain-fed maize potential.",
          "Scenarios from your own assumptions, and survey samples.",
          "How far the estimates can be trusted for an area.",
        ],
      },
      {
        title: "What it does not cover",
        list: [
          "A single farm or village. Each map cell is about 10 km wide.",
          "Land ownership, the crops grown, yields, incomes or prices.",
          "Change over time, forecasts or weather advice.",
          "Fertilizer rates and crop advice.",
          "Countries outside sub-Saharan Africa.",
        ],
      },
      {
        title: "What happens when you leave something out",
        list: [
          "No country: if several areas share the name, the assistant asks which one you mean and stops there. `Central Region` exists in Ghana, Malawi and Uganda.",
          "No farm size: you get all farms, with the shares under 0.5, 1 and 2 ha.",
          "A town instead of a district: the assistant uses the district the town lies in, and says so.",
          "A misspelt name: the assistant uses the closest name and tells you which.",
          "No scenario inputs: the assistant asks for the share of farms reached, the rate and the price in one question.",
          "No survey design: the assistant proposes 20 clusters of 12 households and waits for your yes.",
          "No ranking length: you get 8 areas. Areas with fewer than 5,000 farms are left out.",
        ],
      },
    ],
    ask: {
      intro: "One question can ask for several things. The assistant then runs one tool for each and answers them together.",
      prompts: [
        { kind: "template", label: "a count and its reliability", text: "How many farms are there in [area], and can I trust that number?" },
        {
          kind: "example",
          text: "How many farms are there in South Africa, and can I trust that number?",
          answer:
            "The maps estimate 1.81 million farms, but the assistant says not to rely on that as an exact count. The label is weak: no survey from South Africa was used, and the paper warns that farm numbers are probably too high where large commercial farms dominate.",
        },
      ],
    },
    dos: [
      "Add the country to every place name.",
      "Give sizes in hectares.",
      "Say most or highest share when you ask for a ranking. The two give different orders.",
      "Say what the figure is for when you want a brief.",
      "Write in your own language. The assistant answers in the language of the question.",
    ],
    avoids: [
      "Asking for a range around a country or district figure. Only the total for the whole region has a published range.",
      "Asking the assistant to choose the share of farms reached, a rate or a price.",
      "Reading a difference between two places as a cause. The maps describe, they do not explain.",
    ],
    related: ["first-question", "places", "answers-and-briefs"],
  },
  {
    slug: "places",
    group: "Getting started",
    nav: "Naming places",
    title: "Name the place you mean",
    summary: "How the assistant finds a country, region, district, town or point, and what it does when a name is unclear.",
    get: "The area the other tools work on, named in the reply and outlined on the map so that you can check it.",
    need: "A place name, best with its country. A latitude and longitude also work.",
    tools: ["resolve_place", "places_near"],
    uses: ["Check which district a town or a trial site lies in.", "Settle a name that several areas share.", "Start from the coordinates of a depot, a market or a field."],
    ask: {
      intro: "The assistant looks up the place before any other step. Names of countries, regions and districts are matched first. If none fits, it searches for a town and uses the district the town lies in.",
      prompts: [
        { kind: "template", label: "by name", text: "How many farms are there in [district or region], [country]?" },
        { kind: "template", label: "by coordinates", text: "Which district is at latitude [latitude], longitude [longitude], and how many farms does it have?" },
        {
          kind: "example",
          label: "a misspelt name",
          text: "How many farms are in Deza, Malawi?",
          answer: "The assistant took Deza to mean Dedza district, in Malawi's Central Region, said so, and gave 357,000 farms with a median size of 0.47 ha.",
        },
        {
          kind: "example",
          label: "a name shared by several areas",
          text: "How many farms are there in Central Region?",
          answer: "No figure. The assistant asked which Central Region was meant: the one in Ghana, Malawi or Uganda.",
        },
        {
          kind: "example",
          label: "coordinates",
          text: "Which district is at latitude -14.37, longitude 34.33, and how many farms does it have?",
          answer: "That point is in Dedza district, Central Region, Malawi, which has an estimated 357,000 farms with a median size of 0.47 ha.",
        },
      ],
    },
    outputs: [
      "The area used, with the region and country it belongs to.",
      "The outline of the area on the map.",
      "A remark when the name was a town, a near match, or shared by several areas.",
    ],
    note: {
      title: "Levels and names",
      text: "The maps hold 44 countries, 580 regions and 4,505 districts, with boundaries from geoBoundaries. The local name of a level differs: a region can be a state or a province, and a district can be a zone or a local government area. When a name exists at two levels, say which you mean. Oromia is a region of Ethiopia and also a zone in Amhara.",
    },
    dos: ["Write the country after the place.", "Say region or district when the name exists at both levels.", "Read which area the reply names before you use the figure."],
    avoids: ["Expecting figures for a town or a village. You get the district around it.", "Places outside sub-Saharan Africa. The maps do not cover them."],
    related: ["prompting", "around-a-point", "profile"],
  },
  {
    slug: "profile",
    group: "Questions and tools",
    nav: "Farm profile",
    title: "Describe the farms of an area",
    summary: "The number of farms, the cropland, the typical sizes and the split by size class, for a country, a region or a district.",
    get: "Farms, cropland, median and mean size, the smallest and largest tenth of farms, an inequality score and the shares under 0.5, 1 and 2 ha.",
    need: "One area. You do not need to give a farm size.",
    tools: ["resolve_place", "farm_profile"],
    uses: ["Get a first picture of an area before you choose a size group.", "Find the typical farm size.", "See how the land is shared between small and large farms."],
    ask: {
      intro: "Name the area and ask for a description, or ask for one measure. For the whole region, write sub-Saharan Africa.",
      prompts: [
        { kind: "template", label: "full description", text: "Describe the farms in [area], [country]: how many there are, how large they are and how unequal the sizes are." },
        { kind: "template", label: "one measure", text: "What is the median farm size in [area], [country]?" },
        {
          kind: "example",
          text: "Describe the farms in Dedza, Malawi: how many there are, how large they are and how unequal the sizes are.",
          answer:
            "Dedza has about 357,000 farms on 196,000 ha of cropland. The median farm is 0.47 ha and the mean 0.55 ha. One farm in ten is at or below 0.18 ha, and one in ten is at or above 1.02 ha. 89% of farms are under 1 ha. The inequality score (Gini) is 0.37.",
        },
        {
          kind: "example",
          text: "What is the median farm size in Rwanda?",
          answer: "0.24 ha, so half of the farms are smaller than this. The mean is 0.42 ha, and 73% of farms are under 0.5 ha.",
        },
      ],
    },
    outputs: [
      "Farms and cropland.",
      "Median and mean farm size.",
      "The size below which the smallest tenth of farms fall, and above which the largest tenth fall.",
      "An inequality score (Gini) from 0 to 1.",
      "The number of farms under 0.5, 1 and 2 ha, their share of all farms and the share of cropland they hold.",
      "A reliability label with its reasons.",
    ],
    note: {
      title: "Median or mean",
      text: "A few large farms pull the mean up, so the median describes the typical farm better. For sub-Saharan Africa as a whole, the assistant quotes the total printed in the paper, nearly 75 million farms with a range of 49 to 131 million, and adds that the published maps sum to more.",
    },
    dos: ["Use the median when you mean the typical farm.", "Ask for a profile first when you do not yet know which size limit to use."],
    avoids: ["Reading the inequality score as inequality in land ownership. It describes cropped area per farm.", "Asking for the profile of a village. The smallest area is a district."],
    related: ["count-farms", "compare-areas", "reliability"],
  },
  {
    slug: "count-farms",
    group: "Questions and tools",
    nav: "Count farms by size",
    title: "Count the farms in a size range",
    summary: "How many farms are under, over or between the sizes you choose, their share of all farms and the cropland they hold.",
    get: "The number of farms in the range, their share of all farms, the share of cropland they hold and a reliability label. A planning question also gets a brief.",
    need: "An area and a size range in hectares, anywhere from 0 to 60 ha.",
    tools: ["resolve_place", "farms_by_size", "reliability", "write_brief"],
    uses: ["Size a program that is defined by a farm size limit.", "Estimate how many farms are large enough for a product or a service.", "See how much of the cropland a group of farms holds."],
    ask: {
      intro: "Give the place and the size limit. Say what the figure is for if you want a brief with it.",
      prompts: [
        { kind: "template", label: "under a size", text: "How many farms under [size] ha are there in [area], [country]?" },
        { kind: "template", label: "between two sizes", text: "How many farms in [area], [country] are between [smaller size] and [larger size] ha?" },
        { kind: "template", label: "with a brief", text: "We are planning a program for farms under [size] ha in [area], [country]. How many are there?" },
        {
          kind: "example",
          text: "How many farms in Arsi, Ethiopia are between 0.5 and 2 ha?",
          answer: "About 305,000 farms. That is 53% of the 575,000 farms in Arsi zone, and they hold 56% of its cropland. The label is stronger.",
        },
        {
          kind: "example",
          text: "How many farms under 0.5 ha are there in Kano, Nigeria?",
          answer:
            "About 146,000 farms, 18% of the 794,000 farms in Kano State, holding 3% of the cropland. The assistant adds that the label is weak, because the maps miss the dense small farms around Kano city.",
        },
      ],
    },
    outputs: [
      "Farms in the size range.",
      "Their share of all farms in the area.",
      "The share of the area's cropland that they hold.",
      "All farms in the area, for comparison.",
      "A reliability label with its reasons.",
    ],
    note: {
      title: "Where the limit falls",
      text: "The lower size is included and the upper size is not, so under 0.5 ha leaves out a farm of exactly 0.5 ha. Farm size means the land a household planted with crops in a year. Fallow, grazing land and forest are not counted.",
    },
    dos: ["Try a second limit. In Dedza, 191,000 farms are under 0.5 ha and 317,000 are under 1 ha.", "Quote the rounded figure the assistant gives."],
    avoids: ["Treating the count as a census. It is a modelled estimate.", "Size limits finer than the data can support, such as 0.31 ha against 0.32 ha."],
    related: ["profile", "product-fit", "scenario"],
  },
  {
    slug: "rank-areas",
    group: "Questions and tools",
    nav: "Rank areas",
    title: "Find where a group of farms is concentrated",
    summary: "Rank the districts or regions of a country, or all countries, by the farms in a size range, by their share, by median size or by total farms.",
    get: "A ranked list of up to 15 areas with, for each, the farms in the range, their share, the median size and all farms.",
    need: "A country or a region to look inside, the level to rank and what to rank by.",
    tools: ["resolve_place", "rank_areas"],
    uses: ["Choose the districts where a program should start.", "Find where a product has the most farms of the right size.", "See which countries have the smallest farms."],
    ask: {
      intro: "Say which areas to rank, inside what, and by what. Most farms ranks by number. Highest share ranks by percentage.",
      prompts: [
        { kind: "template", label: "by number", text: "Which [districts or regions] in [country] have the most farms under [size] ha?" },
        { kind: "template", label: "by share", text: "Which [districts or regions] in [country] have the highest share of farms under [size] ha?" },
        { kind: "template", label: "countries", text: "Which countries have the highest share of farms under [size] ha?" },
        {
          kind: "example",
          text: "Which districts in Malawi have the most farms under 0.5 ha?",
          answer:
            "Lilongwe has the most, with 290,000 farms. Next come Zomba (205,000), Thyolo (205,000), Dedza (191,000), Blantyre (165,000) and Machinga (165,000). The assistant adds that by share Thyolo stands out: 80% of its farms are under 0.5 ha, against 50% in Lilongwe.",
        },
        {
          kind: "example",
          text: "Which countries have the highest share of farms under 0.5 ha?",
          answer: "Rwanda, with 73%. Next come Burundi (58%), Malawi (51%), Kenya (46%) and Ethiopia (41%). By number the order changes: Ethiopia has 5.09 million such farms and Rwanda 1.97 million.",
        },
      ],
    },
    outputs: [
      "The rank of each area.",
      "Farms in the size range, and their share of the area's farms.",
      "The median farm size and all farms of each area.",
      "How many areas were ranked, and how many were left out for having too few farms.",
    ],
    sections: [
      {
        title: "Options",
        list: [
          "Rank by farms in the range, by their share, by median farm size or by all farms.",
          "Ask for the highest or the lowest.",
          "The list has 8 areas unless you ask for another number, up to 15.",
          "Areas with fewer than 5,000 farms are left out, because shares mean little there. Ask for another threshold if you need one.",
          "Countries can only be ranked across all of sub-Saharan Africa. A circle or a travel-time area cannot be ranked.",
        ],
      },
    ],
    note: {
      title: "Number or share",
      text: "The two rankings answer different questions. A program that wants to reach as many very small farms as possible starts where the number is highest. A program that wants most of the farms it meets to be very small starts where the share is highest.",
    },
    dos: ["Say most or highest share.", "Ask for both rankings when you are not sure which one you need."],
    avoids: ["Reading a small gap between two neighbors in the list as a real difference.", "Ranking districts across the whole region in one question. Rank inside a country."],
    related: ["compare-areas", "count-farms", "reliability"],
  },
  {
    slug: "compare-areas",
    group: "Questions and tools",
    nav: "Compare areas",
    title: "Compare areas side by side",
    summary: "Put two to five areas next to each other on farm numbers, typical sizes and size classes.",
    get: "For each area: farms, median and mean size, and the farms under a size limit with their share of farms and of cropland.",
    need: "Two to five areas. They can be countries, regions, districts or a mix. The size limit is 0.5 ha unless you give another.",
    tools: ["resolve_place", "compare_areas"],
    uses: ["Choose between candidate districts for a pilot.", "Show how different the farms are in the countries of one program.", "Check whether one design can serve several areas."],
    ask: {
      intro: "List the areas. Add a size limit if 0.5 ha is not the one you care about.",
      prompts: [
        { kind: "template", text: "Compare farm sizes in [area 1], [area 2] and [area 3]." },
        { kind: "template", label: "with a size limit", text: "Compare the farms under [size] ha in [district 1] and [district 2], [country]." },
        {
          kind: "example",
          text: "Compare farm sizes in Rwanda, Malawi and Zambia.",
          answer:
            "Farms are smallest in Rwanda (median 0.24 ha, 2.69 million farms, 73% under 0.5 ha), larger in Malawi (0.49 ha, 5.56 million farms, 51%) and much larger in Zambia (1.42 ha, 938,000 farms, 14%). Malawi has the most farms under 0.5 ha, 2.86 million, while Rwanda has the highest share.",
        },
      ],
    },
    outputs: [
      "Farms, median and mean farm size for each area.",
      "Farms under the size limit, their share of farms and the cropland they hold, for each area.",
      "The lowest reliability label among the areas, with the reasons for each.",
      "In a brief, a chart of the size classes of up to three areas.",
    ],
    dos: ["Compare areas of the same level when you can.", "Follow up with a ranking when you have more than five candidates."],
    avoids: ["Comparing a strong estimate with a weak one without saying so. The reply gives the label of each area."],
    related: ["rank-areas", "profile", "reliability"],
  },
  {
    slug: "product-fit",
    group: "Questions and tools",
    nav: "Product fit",
    title: "Check whether a product fits the farms",
    summary: "See how many farms are large enough for a pack size, a machine or a service, and compare two options.",
    get: "The farms at or above each size you name, their share of all farms, and a brief that states what suit means.",
    need: "An area and one or two sizes in hectares that the product needs.",
    tools: ["resolve_place", "farm_profile", "farms_by_size", "reliability", "write_brief"],
    uses: ["Choose between two pack sizes for seed or fertilizer.", "Check whether enough farms reach the area a machine needs to pay off.", "Find the share of farms a service would leave out."],
    ask: {
      intro: "Say what the product needs in hectares. The assistant counts the farms that are at least that large.",
      prompts: [
        { kind: "template", label: "two options", text: "Would a [product] for [size A] ha or for [size B] ha suit more farms in [area], [country]?" },
        { kind: "template", label: "a minimum size", text: "We offer [service or machine] and need at least [size] ha per farm to break even. Is [area or country] a good fit?" },
        {
          kind: "example",
          text: "Would a seed pack for 0.25 ha or for 0.5 ha suit more farms in Arsi, Ethiopia?",
          answer:
            "The 0.25 ha pack suits more farms: 467,000 farms in Arsi are at least that large, against 375,000 for 0.5 ha. The assistant notes that these are whole-farm sizes, not the area sown to one crop.",
        },
        {
          kind: "example",
          text: "We rent out two-wheel tractors and need at least 2 ha per farm to break even. Is Zambia a good fit?",
          answer: "Zambia looks like a targeted fit: an estimated 351,000 farms (37%) have 2 ha or more, with Kalomo district holding the most. The brief adds that these farms hold 70% of the cropland, and the assistant asks whether you mean 2 ha of cropland per farm or 2 ha hired out.",
        },
      ],
    },
    outputs: [
      "Farms at or above each size, and their share of all farms.",
      "Farms between the two sizes, when you compare two options.",
      "The median farm size, to place the product against the typical farm.",
      "A brief with the comparison, cautions and next steps.",
    ],
    note: {
      title: "Whole farms, not one crop",
      text: "The maps give the whole cropped area of a farm. They do not say how much of it goes to maize, beans or any other crop. A farm that splits its land between crops has less room for a single product than its size suggests.",
    },
    dos: ["State the size the product needs.", "Ask which farms would be left out, as well as which would be served."],
    avoids: ["Asking which crops the farms grow, or what they can pay. The maps do not hold that.", "Reading the farm count as the number of buyers."],
    related: ["count-farms", "rank-areas", "scenario"],
  },
  {
    slug: "around-a-point",
    group: "Questions and tools",
    nav: "Around a town or depot",
    title: "Count the farms around a town, depot or market",
    summary: "Make an area from everywhere within a distance of a point, or within a travel time by road, and ask about the farms inside it.",
    get: "An area drawn on the map around the point, and the same figures as for a district: farms, sizes and size classes.",
    need: "A town or a latitude and longitude, and either a distance of 1 to 300 km or a travel time of 5 to 60 minutes.",
    tools: ["resolve_place", "travel_time_area", "circle_area", "farm_profile", "farms_by_size"],
    uses: ["Size the catchment of a depot, a mill or a market.", "Count the farms an extension office can reach in half an hour.", "Describe the farms around a trial site."],
    ask: {
      intro: "Say minutes for travel by road and km for a straight-line distance. Travel is by car unless you say walking or cycling.",
      prompts: [
        { kind: "template", label: "travel time", text: "How many farms are within [minutes] minutes' drive of [town], [country]?" },
        { kind: "template", label: "distance", text: "How many farms under [size] ha are within [distance] km of [town], [country]?" },
        {
          kind: "example",
          text: "How many farms are within 30 minutes' drive of Kasungu town in Malawi?",
          answer:
            "About 43,100 farms. Their median size is 0.73 ha and 67% are under 1 ha. The label is moderate, because the area is small and single map cells matter. The assistant states where it placed the town center.",
        },
        {
          kind: "example",
          text: "How many farms under 1 ha are within 50 km of Kumasi, Ghana?",
          answer: "About 21,000 farms. That is 37% of the 57,300 farms in the circle, and they hold 8% of its cropland. The assistant says it measured 50 km in a straight line from central Kumasi.",
        },
      ],
    },
    outputs: [
      "The outline of the area and the starting point on the map.",
      "Farms, median size and size classes inside the area.",
      "The point the assistant used, so that you can correct it.",
      "A reliability label. Small areas are rated lower.",
    ],
    note: {
      title: "Travel times",
      text: "Travel times come from Mapbox and typical road speeds. Rural tracks and the rainy season can be much slower. A map cell is about 10 km wide, so an area of a few cells gives a rough figure only.",
    },
    dos: ["Name the town with its country, or give coordinates.", "Use a longer time or distance when the label comes back weak."],
    avoids: ["Very small areas. A circle of a few kilometers covers too few map cells to describe.", "Asking for a ranking inside a circle or a travel-time area. Rankings need a country or a region."],
    related: ["places", "count-farms", "reliability"],
  },
  {
    slug: "context",
    group: "Questions and tools",
    nav: "Setting of an area",
    title: "Describe the setting of an area",
    summary: "Average rainfall, travel time to town, population density, cattle and rain-fed maize potential for an area.",
    get: "Five figures that describe where the farms are, each an average over the map cells of the area.",
    need: "One area.",
    tools: ["resolve_place", "area_context"],
    uses: ["Describe a district in a proposal or a baseline.", "Judge how hard the farms are to reach.", "Compare the setting of two candidate areas."],
    ask: {
      intro: "Name the area and the measures you want. Ask for all five if you want the full picture.",
      prompts: [
        { kind: "template", text: "What are the rainfall, travel time to town and population density around farms in [area], [country]?" },
        { kind: "template", label: "all five", text: "Describe the setting of [area], [country]: rainfall, access to town, population, cattle and maize potential." },
        {
          kind: "example",
          text: "What are the rainfall, travel time to town and population density around farms in Dedza, Malawi?",
          answer: "Rainfall on cropland is 990 mm a year, travel time to a town of 50,000 people is 2.6 hours, and population density around farms is 260 people per km². The assistant adds that the rainfall figure is not a forecast.",
        },
      ],
    },
    outputs: [
      "Average annual rainfall on cropland, in mm a year.",
      "Travel time to the nearest town of 50,000 people.",
      "Population density around farms, in people per km².",
      "Rain-fed maize potential, in t/ha.",
      "Cattle per farm.",
    ],
    note: {
      title: "Averages, not forecasts",
      text: "These are long-term averages from the layers published with the maps. Maize potential is what rainfall would allow with no other limits, and farmers harvest far less. The same layers were used to predict farm size, so they cannot be used to confirm it.",
    },
    dos: ["Use these figures to describe an area.", "Ask for the farm profile in the same question when you need both."],
    avoids: ["Asking for this season's rainfall or a forecast.", "Reading maize potential as a yield, or as advice on what to grow."],
    related: ["profile", "compare-areas", "prompting"],
  },
  {
    slug: "scenario",
    group: "Questions and tools",
    nav: "Scenario and cost",
    title: "Work out a scenario and its cost",
    summary: "Turn a share of farms reached, a rate per hectare and a price into farms, hectares, quantities and costs.",
    get: "Farms reached, cropland covered, the quantity needed, the total cost and the cost per farm.",
    need: "An area, a farm size range and the share of those farms that take part. Add a rate per hectare for quantities, and a price for costs.",
    tools: ["resolve_place", "scenario", "write_brief"],
    uses: ["Estimate the seed or fertilizer a program would need.", "Put a first cost on a subsidy or a voucher scheme.", "Compare two levels of participation."],
    ask: {
      intro: "Give every assumption in the question. The assistant shows them back to you under Run this scenario? and works only after you choose Run scenario.",
      prompts: [
        {
          kind: "template",
          text: "Take the farms under [size] ha in [area], [country]. If [share]% take part, at [rate] [unit] per ha and [currency] [price] per [unit], how much do we need and what does it cost?",
        },
        { kind: "template", label: "farms and land only", text: "If [share]% of the farms under [size] ha in [area], [country] take part, how many farms and how much land is that?" },
        {
          kind: "example",
          text: "Take the farms under 0.5 ha in Dedza, Malawi. If 20% take part, at 100 kg of NPK per ha and USD 1.20 per kg, how much do we need and what does it cost?",
          answer:
            "After the yes: about 1.09 million kg of NPK, costing about USD 1.31 million, to reach 38,100 farms. The rate and the price in this example are ours and are not recommendations.",
        },
      ],
    },
    outputs: [
      "Farms in the size range, and the farms reached.",
      "Cropland covered on those farms.",
      "The quantity needed, when you give a rate.",
      "The total cost and the cost per farm reached, when you also give a price.",
      "A brief that lists the assumptions you gave.",
    ],
    sections: [
      {
        title: "How it is worked out",
        list: [
          "Farms reached = farms in the size range × the share that take part.",
          "Cropland covered = the cropland of those farms × the same share.",
          "Quantity = cropland covered × the rate per hectare.",
          "Cost = quantity × the price per unit.",
        ],
      },
    ],
    note: {
      title: "A calculation, not a forecast",
      text: "The result follows from your assumptions. It does not predict how many farms will take part, and it assumes that each farm treats its whole cropped area. The assistant does not suggest a share, a rate or a price, and it gives no fertilizer recommendations.",
    },
    dos: ["Give the share, the rate with its unit, and the price with its currency.", "Run the scenario twice with a low and a high share to see the spread."],
    avoids: ["Asking the assistant to pick a typical rate or price.", "Quoting the cost without the assumptions behind it."],
    related: ["count-farms", "survey-sample", "answers-and-briefs"],
  },
  {
    slug: "survey-sample",
    group: "Questions and tools",
    nav: "Survey sample",
    title: "Plan a survey sample",
    summary: "Draw survey clusters where the farms of a size group are, and see how precise the survey would be.",
    get: "A list of clusters with their coordinates and districts, the number of households to interview, the margin of error, and the clusters as points on the map.",
    need: "An area and a farm size range. The number of clusters and of households per cluster are optional.",
    tools: ["resolve_place", "sampling_frame", "farms_by_size", "reliability", "write_brief"],
    uses: ["Prepare a baseline survey of small farms in a region.", "See what a larger or smaller sample does to precision.", "Give a field team a first list of places to visit."],
    ask: {
      intro: "The assistant shows the design under Draw this survey sample? and draws it only after you choose Draw sample. Without numbers from you it proposes 20 clusters of 12 households.",
      prompts: [
        { kind: "template", label: "standard design", text: "Help me plan a survey of farms under [size] ha in [area], [country]." },
        { kind: "template", label: "your own design", text: "Draw a survey sample of farms under [size] ha in [area], [country], with [number] clusters of [number] households." },
        {
          kind: "example",
          text: "Help me plan a survey of farms under 1 ha in Oromia region, Ethiopia.",
          answer: "After the yes: 240 households, with a margin of error of about ±9.2 percentage points, covering an estimated 3.16 million farms under 1 ha.",
        },
        {
          kind: "example",
          text: "Draw a survey sample of farms under 1 ha in Oromia region, Ethiopia, with 30 clusters of 10 households.",
          answer: "After the yes: 300 households in 30 clusters, with a margin of error of about ±7.8 percentage points for percentages that describe the whole region.",
        },
      ],
    },
    outputs: [
      "Each cluster with its longitude, latitude, district and the farms in the size range.",
      "Households to interview: clusters × households per cluster.",
      "The margin of error for a percentage, at 95% confidence.",
      "The clusters as points on the map.",
      "A brief with the design and what to do next.",
    ],
    sections: [
      {
        title: "Options",
        list: [
          "Clusters: 2 to 60. The standard is 20.",
          "Households per cluster: 2 to 50. The standard is 12.",
          "Likeness of farms in one cluster: 0 to 0.9. The standard is 0.1, a common planning value.",
          "The draw can be repeated: the same design gives the same clusters.",
        ],
      },
    ],
    note: {
      title: "From clusters to households",
      text: "A cluster is a map cell of about 10 km, chosen with a chance proportional to the farms of the size group in it. The maps do not list farms, so a field team still has to list the farms in each cluster before choosing households. The margin of error holds for the whole area, not for each zone or district inside it.",
    },
    dos: ["Agree on the area and the size group before you draw.", "Ask for more clusters, not more households per cluster, when you need more precision."],
    avoids: ["Replacing a cluster that falls on a border. List only the farms inside your area.", "Comparing districts with a sample designed for a whole region."],
    related: ["count-farms", "scenario", "reliability"],
  },
  {
    slug: "reliability",
    group: "Questions and tools",
    nav: "Reliability",
    title: "Check how far to trust a figure",
    summary: "The reliability label of an area with its reasons, and a comparison with the household survey where the country has one.",
    get: "A label (stronger, moderate or weak), the reasons behind it, and the map estimate next to the survey result for the country.",
    need: "One area.",
    tools: ["resolve_place", "reliability"],
    uses: ["Decide whether a district figure is firm enough to plan with.", "Explain the limits of a figure to a partner or a donor.", "Choose between a district and the region around it."],
    ask: {
      intro: "Ask about the reliability of an area, or add the question to any other one.",
      prompts: [
        { kind: "template", text: "How reliable are the farm size estimates for [area], [country]?" },
        { kind: "template", label: "with a count", text: "How many farms are there in [area], and can I trust that number?" },
        {
          kind: "example",
          text: "How reliable are the farm size estimates for Kano State, Nigeria?",
          answer:
            "Weak. The maps miss the dense small farms of the Kano Close-Settled Zone. For Nigeria as a whole, the maps put 32% of farms under 0.5 ha against 26.2% in the household survey, and the median farm at 1 ha against 1.3 ha. The assistant suggests checking against local records or a field survey before relying on the figures.",
        },
      ],
    },
    outputs: [
      "The label and its reasons.",
      "Where the country has a survey: the share of farms under 0.5 ha and the median size, on the maps and in the survey.",
      "The cautions that hold everywhere: large commercial farms are probably under-counted, and farm numbers depend on the cropland map used.",
    ],
    sections: [
      {
        title: "How the label is set",
        table: {
          columns: ["Label", "When it is given"],
          rows: [
            ["Stronger", "A household survey from the country helped train the maps, and the area spans 25 map cells or more"],
            ["Moderate", "A survey and 5 to 24 cells, or no survey and 25 cells or more. The whole region is also rated moderate"],
            ["Weak", "Fewer than 5 cells, or no survey and fewer than 25 cells, or an area the paper names as a weak spot: South Africa and Kano State"],
          ],
        },
      },
    ],
    note: {
      title: "A guide to caution",
      text: "The rule behind the label is ours. It has not been checked against independent data, so read it as a guide to caution and not as a measure of error. The surveys were used to train the maps, so agreement with them is not independent proof.",
    },
    dos: ["Read the label before you use a district figure.", "Use the region around a small district when its label is weak."],
    avoids: ["Asking for a margin of error on a country or district figure. The paper gives none.", "Dropping the label when you pass a figure on."],
    related: ["profile", "count-farms", "answers-and-briefs"],
  },
  {
    slug: "answers-and-briefs",
    group: "Results and connections",
    nav: "Answers and briefs",
    title: "Read answers, briefs and the map",
    summary: "What each part of a reply shows, what a brief contains, and how to use the map.",
    get: "A way to check every figure: what it measures, how it was worked out and where it comes from.",
    need: "A reply from the assistant.",
    tools: ["write_brief"],
    sections: [
      {
        title: "Parts of a reply",
        list: [
          "Steps: one line for each tool the assistant ran, such as Found the place or Counted farms. Open a step to see the exact values.",
          "Figures: each number from a tool is underlined. Hover over it or tap it to see its kind (map estimate, survey result, printed in the paper, or scenario), its method and its source.",
          "The check: a planning answer ends by asking whether the area and the size group are right.",
          "Follow-up questions: after a brief, the reply offers two or three questions you can ask next.",
        ],
      },
      {
        title: "Parts of a brief",
        list: [
          "The question and a short answer.",
          "Findings, each with its figures.",
          "Assumptions you gave, for a scenario or a survey sample.",
          "Next steps and Take care: what to do with the answer, and what limits it in this area.",
          "How far to trust this: the reliability label with its reasons.",
          "What these maps cannot tell you.",
          "A chart of farms and cropland by size class.",
          "Figures and sources: every figure in the brief with its method and source.",
        ],
      },
      {
        title: "The map",
        list: [
          "Choose a layer: Median farm size, Number of farms, or Farms under 0.5 ha.",
          "The area of the last answer is outlined. Survey clusters and starting points appear as points.",
          "Click a district to see its farms, median size, share under 0.5 ha, size chart and reliability label. Choose Ask about this area to put it in a question.",
        ],
      },
    ],
    ask: {
      intro: "A planning question gets a brief without your asking. For any other question, ask for one.",
      prompts: [
        { kind: "template", text: "Write a brief on farms under [size] ha in [area], [country]." },
        {
          kind: "example",
          text: "Write a brief on farms under 1 ha in Thyolo district, Malawi.",
          answer: "Thyolo has an estimated 253,000 farms under 1 ha, which is 99% of all its farms, and the brief is ready. The assistant then asks whether Thyolo district and farms under 1 ha are what you meant.",
        },
      ],
    },
    note: {
      title: "When a number is missing",
      text: "The assistant cannot type a result itself. It marks where a figure goes and the server puts in the value from the tool. A number that came neither from a tool nor from your question is taken out, and the reply shows (number removed: no source) in its place. Ask the question again in other words if that leaves a gap.",
    },
    dos: ["Check the area named in the reply first.", "Open the figures you will quote, and keep the brief's list of sources with them."],
    avoids: ["Copying a figure without its label of reliability.", "Treating the text around a figure as checked. The figures come from the tools, but an AI writes the sentences and can be wrong."],
    related: ["first-question", "reliability", "mcp"],
  },
  {
    slug: "mcp",
    group: "Results and connections",
    nav: "Use the tools elsewhere",
    title: "Use the tools from your own AI system",
    summary: "Connect an AI assistant that speaks MCP to the same {toolCount} tools, and prompt it to use them well.",
    get: "The same calculations as on this site, returned as figures with a value, a unit, a method and a source.",
    need: "An assistant or a program that supports the Model Context Protocol (MCP) over HTTP. No key is needed.",
    tools: [],
    sections: [
      {
        title: "Connect",
        steps: [
          "In your assistant, add a new MCP server of type HTTP.",
          "Give it this site's address followed by `/api/mcp`.",
          "Leave the key empty. The tools only read data.",
          "Ask a question that names a place. Your assistant should call `resolve_place` first, then the tool that fits.",
        ],
      },
      {
        title: "What a tool returns",
        list: [
          "`areas`: the areas the tool worked on, each with an id such as `MWI-2-6` that the other tools accept.",
          "`figures`: each with an `id`, a `label`, a `value`, a rounded `display` text for quoting, a `unit`, a `method` and a `source`.",
          "`reliability`: the label and its reasons, for tools that describe an area.",
          "`table` and `notes`: rows for rankings and samples, and cautions to pass on.",
        ],
      },
    ],
    ask: {
      intro: "Your assistant does not have the instructions this site gives its own. Put the rules that matter in its system prompt or in the question.",
      prompts: [
        {
          kind: "template",
          label: "instructions for your assistant",
          text: "Use the farm size tools for any figure about farms in sub-Saharan Africa. Find each place with resolve_place first. Quote figures as their display text, never work out a number yourself, and pass on the reliability label and the notes. Do not choose a share of farms reached, a rate or a price for a scenario: ask me.",
        },
        { kind: "template", label: "a question", text: "Using the farm size tools, how many farms under [size] ha are there in [area], [country], and how reliable is that figure?" },
      ],
    },
    note: {
      title: "What the connection leaves out",
      text: "This site removes numbers that have no source and asks for your yes before a scenario or a survey sample. Those safeguards belong to the chat here, so a connected assistant has to provide its own. Each visitor can make {mcpPerDay} tool calls a day.",
    },
    dos: ["Tell your assistant to quote the display text of a figure.", "Keep the method and the source with any figure you store."],
    avoids: ["Letting your assistant add, subtract or divide figures by itself.", "Asking for survey records. Only the published country summaries are served."],
    related: ["answers-and-briefs", "prompting", "reliability"],
  },
];

export const docBySlug = (slug: string) => DOC_PAGES.find((p) => p.slug === slug);

/** The page that explains each tool. */
export const TOOL_PAGE: Record<DocTool, string> = {
  resolve_place: "places",
  places_near: "places",
  farm_profile: "profile",
  farms_by_size: "count-farms",
  rank_areas: "rank-areas",
  compare_areas: "compare-areas",
  area_context: "context",
  scenario: "scenario",
  sampling_frame: "survey-sample",
  reliability: "reliability",
  travel_time_area: "around-a-point",
  circle_area: "around-a-point",
  write_brief: "answers-and-briefs",
};

/** The brief is written by the chat on this site only, so it is not among the farm tools. */
export const BRIEF_TOOL = {
  title: "Write a brief",
  description: "Turn an answer into a one-page brief with findings, next steps, cautions and the source of every figure. Only in the chat on this site.",
};

/** When the worked examples were last sent to the assistant. */
export const EXAMPLES_TESTED = "22 December 2026";
