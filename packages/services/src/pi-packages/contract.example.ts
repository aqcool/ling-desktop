import type { IPiPackagesService } from "./contract.js";

export async function exampleSearchPiPackages(service: IPiPackagesService) {
  return service.searchGallery({ query: "mcp", size: 10 });
}
