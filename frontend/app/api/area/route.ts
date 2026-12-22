import { z } from "zod";
import { areaAtPoint } from "@/lib/farm/areas";
import { FarmToolError } from "@/lib/farm/errors";
import { farmTools } from "@/lib/farm/tools";

const query = z.union([
  z.object({ id: z.string().regex(/^[A-Z]{3}(-\d-\d+)?$/) }),
  z.object({ lon: z.coerce.number().min(-20).max(55), lat: z.coerce.number().min(-36).max(30) }),
]);

/** Facts for one administrative area, for the map panel. No model involved. */
export async function GET(request: Request) {
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ message: "Give an area id, or a longitude and latitude." }, { status: 400 });
  const input = parsed.data;
  try {
    const id = "id" in input ? input.id : areaAtPoint(input.lon, input.lat)?.id;
    if (!id) return Response.json({ message: "That point is outside the countries the maps cover." }, { status: 404 });
    const result = await farmTools.farm_profile.run({ area_id: id });
    return Response.json(result, { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
  } catch (error) {
    if (error instanceof FarmToolError) return Response.json({ message: error.message }, { status: 404 });
    throw error;
  }
}
