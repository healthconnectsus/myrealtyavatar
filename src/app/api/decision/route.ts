import { one, query } from "@/lib/db";
import { cleanAnswers, danielSays, finished, type Answers, type Decision } from "@/lib/decide";
import { readBody } from "@/lib/guard";
import { addEvent, ownPage, Refused, requireMe, route } from "@/lib/home";
import type { Mode } from "@/lib/types";
import { checkWatches } from "@/lib/watch";

/** My answers, and the others' only once we have both finished. */
export const GET = () =>
  route(async (): Promise<Decision> => {
    const me = await requireMe();
    const [home, rows, watches] = await Promise.all([
      one<{ mode: Mode }>("select mode from home where id = $1", [me.home_id]),
      query<{ member_id: string; name: string; answers: Answers; done: boolean }>("select d.member_id, m.name, d.answers, d.done from decision d join member m on m.id = d.member_id where d.home_id = $1 order by d.updated_at", [me.home_id]),
      query<{ kind: "rate" | "price"; below: number; met: boolean }>("select kind, below, met_at is not null as met from watch where member_id = $1 order by kind desc", [me.id]),
    ]);
    const mine = rows.find((row) => row.member_id === me.id);
    const mode = home!.mode;
    const answers = cleanAnswers(mine?.answers);
    // Buying and selling ask different questions, so answers from the other side don't count.
    const current = answers.mode === mode ? answers : cleanAnswers({ mode });
    const done = !!mine?.done && finished(current);
    const others = rows.filter((row) => row.member_id !== me.id && cleanAnswers(row.answers).mode === mode).map((row) => ({ name: row.name === "You" ? "Your partner" : row.name, done: row.done, ...(done && row.done && { answers: cleanAnswers(row.answers) }) }));
    return { answers: current, done, watches, others: others.length ? others : [{ name: "Daniel", done: true, sample: true, ...(done && { answers: danielSays(mode) }) }] };
  });

export const PUT = (request: Request) =>
  route(async () => {
    await ownPage();
    const me = await requireMe();
    const body = await readBody(request);
    if (body.answers) {
      const answers = cleanAnswers(body.answers);
      const done = finished(answers);
      const before = await one<{ done: boolean }>("select done from decision where member_id = $1", [me.id]);
      await query(
        `insert into decision (member_id, home_id, answers, done) values ($1, $2, $3, $4)
         on conflict (member_id) do update set answers = excluded.answers, done = excluded.done, updated_at = now()`,
        [me.id, me.home_id, JSON.stringify(answers), done],
      );
      if (done && !before?.done) await addEvent(me.home_id, me.id, "decide", "finished the decision walk. Do yours, then compare");
    }
    if (body.watch) {
      const { kind, below } = body.watch;
      if (kind !== "rate" && kind !== "price") throw new Refused("Pick a rate or a price.");
      if (below === null) await query("delete from watch where member_id = $1 and kind = $2", [me.id, kind]);
      else {
        const value = Number(below);
        if (!(value > 0 && value < (kind === "rate" ? 20 : 1e9))) throw new Refused("Check the number.");
        await query(
          `insert into watch (member_id, home_id, kind, below) values ($1, $2, $3, $4)
           on conflict (member_id, kind) do update set below = excluded.below, met_at = null`,
          [me.id, me.home_id, kind, value],
        );
        await checkWatches(me.home_id);
      }
    }
  });
