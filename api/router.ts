import { createRouter, publicQuery } from "./middleware";
import { fireRunRouter } from "./fireRunRouter";
import { reflectionRouter } from "./reflectionRouter";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  fireRun: fireRunRouter,
  reflection: reflectionRouter,

  // TODO: add feature routers here, e.g.
  // todo: createRouter({
  //   list: publicQuery.query(() => findTodos()),
  // }),
});

export type AppRouter = typeof appRouter;
