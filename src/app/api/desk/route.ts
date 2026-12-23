import { act, readDesk, requireAccount } from "@/lib/desk";
import type { Area } from "@/lib/desk-types";
import { readBody } from "@/lib/guard";
import { ownPage, Refused, route } from "@/lib/home";

export const GET = (request: Request) =>
  route(async () => {
    const area = new URL(request.url).searchParams.get("area");
    if (area !== "user" && area !== "admin" && area !== "super") throw new Refused("Not found.", 404);
    return readDesk(area satisfies Area);
  });

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const result = await act(await requireAccount(), await readBody(request));
    return Array.isArray(result) ? { ok: true } : result;
  });
