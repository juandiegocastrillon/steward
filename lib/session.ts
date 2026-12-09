import { connection } from "next/server";
import { cache } from "react";
import { getWorldState } from "./sim/world";
import { getVisitor } from "./visitor";

// The visitor and their world's clock, for a page render. Waits for the request
// (never prerendered) and seeds the world on first visit. Cached per request.
export const currentWorld = cache(async () => {
  await connection();
  const visitor = await getVisitor();
  if (!visitor) throw new Error("No visitor cookie. Reload the page.");
  const world = await getWorldState(visitor.id);
  return { visitor, world, worldId: visitor.id };
});
