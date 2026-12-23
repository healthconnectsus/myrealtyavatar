import { signIn } from "@/lib/account";
import { areaOf, areaPath } from "@/lib/desk-types";
import { ownPage, route, text } from "@/lib/home";

export const POST = (request: Request) =>
  route(async () => {
    await ownPage();
    const body = await request.json();
    const role = await signIn(text(body.email, 120), typeof body.password === "string" ? body.password : "");
    return { to: areaPath[areaOf(role)] };
  });
