import { topicWireFrameCandidateSchema } from "./contract.js";
export const parseIncomingFrame = (input: unknown) =>
  topicWireFrameCandidateSchema.safeParse(input);
