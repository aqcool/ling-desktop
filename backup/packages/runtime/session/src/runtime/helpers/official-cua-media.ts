import type { ModelMessageContentBlock } from "../deps.js";

export const OFFICIAL_CUA_RASTER_UNAVAILABLE_TEXT =
  "This CUA raster is not visible in this request. " +
  "Do not send a coordinate target; capture a new raster first.";

export function officialCuaImageRefIndexesForUnavailableMedia(
  _content: readonly ModelMessageContentBlock[],
  _unavailableMediaIndexes: ReadonlySet<number>,
): Set<number> {
  return new Set<number>();
}

export function officialCuaRasterUnavailableBlock(): ModelMessageContentBlock {
  return { type: "text", text: OFFICIAL_CUA_RASTER_UNAVAILABLE_TEXT };
}
