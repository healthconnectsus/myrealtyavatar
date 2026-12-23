import { areaPath, type Area } from "@/lib/desk-types";
import { readBody } from "@/lib/guard";
import { ownPage, Refused, route } from "@/lib/home";
import { enterSandbox } from "@/lib/sandbox";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const area = (await readBody(request)).area as Area;
    if (!Object.hasOwn(areaPath, area)) throw new Refused("Not found.", 404);
    await enterSandbox(area);
    return { to: areaPath[area] };
  });
