import { createPiSubscription, type PiSubscriptionOptions } from "./index.js";

export async function hasSubscription(options: PiSubscriptionOptions) {
  const { models, id } = createPiSubscription(options);
  return (await models.checkAuth(id))?.type === "oauth";
}
