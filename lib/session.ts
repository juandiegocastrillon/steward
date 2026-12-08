import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getWorldState } from "./sim/world";
import { getVisitor } from "./visitor";

// The signed-in visitor and their world's clock, for a page render. Waits for the
// request (never prerendered), sends signed-out visitors to sign in, seeds the
// world on first visit. Cached per request.
export const currentWorld = cache(async () => {
  await connection();
  const visitor = await getVisitor();
  if (!visitor) redirect("/auth/sign-in");
  const world = await getWorldState(visitor.id);
  return { visitor, world, worldId: visitor.id };
});
