import { DomUtils, parseDocument } from "htmlparser2";
import { z } from "zod";
import type { PiGalleryPackage, PiGalleryQuery, PiGallerySearchResult } from "./contract.js";

export const npmPackageName = /^(?:@[\w~-][\w.~-]*\/)?[\w~-][\w.~-]*$/;

async function request(url: URL) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: "error" });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`${url.hostname} HTTP ${response.status}`);
  }
  return response;
}

async function catalog({
  query,
  type,
  sort,
  page = 1,
}: PiGalleryQuery): Promise<PiGallerySearchResult> {
  const url = new URL("https://pi.dev/packages");
  if (query?.trim()) url.searchParams.set("name", query.trim());
  if (type && type !== "all") url.searchParams.set("type", type);
  if (sort && sort !== "downloads") url.searchParams.set("sort", sort);
  if (page > 1) url.searchParams.set("page", String(page));

  // Pi 目录在服务端按类型排序并分页。只提取卡片文本，安装源从校验过的包名构造。
  const doc = parseDocument(await (await request(url)).text());
  const count = DomUtils.findOne((el) => el.attribs.class === "packages-count", doc.children);
  const range =
    count &&
    DomUtils.textContent(count)
      .trim()
      .match(/^(?:\d+[-–](\d+)\s*\/\s*)?(\d+)(?:\s*\(|$)/);
  if (!range) throw new Error("Invalid Pi catalog");
  const total = Number(range[2]);
  const hasMore = Number(range[1]) < total;
  const packages: PiGalleryPackage[] = [];
  for (const card of DomUtils.findAll(
    (el) => el.attribs["data-package-card"] === "true",
    doc.children,
  )) {
    const name = card.attribs["data-package-name"];
    if (!name || !npmPackageName.test(name)) continue;
    const links = DomUtils.getElementsByTagName("a", card);
    const link = (label: string) =>
      links.find((el) => DomUtils.textContent(el).trim() === label)?.attribs.href;
    const version = URL.parse(link("report") ?? "")?.searchParams.get("package-version");
    const desc = DomUtils.findOne((el) => el.attribs.class === "packages-desc", card.children);
    const meta = DomUtils.findOne((el) => el.attribs.class === "packages-meta", card.children);
    const author = meta && DomUtils.findOne((el) => el.name === "span", meta.children);
    const date = new Date(Number(card.attribs["data-package-date"]));
    packages.push({
      name,
      source: `npm:${name}`,
      version: version ?? "",
      description: desc ? DomUtils.textContent(desc) : "",
      keywords: card.attribs["data-package-types"]?.split(/\s+/).filter(Boolean) ?? [],
      downloads: Number(card.attribs["data-package-downloads"]) || 0,
      date: Number.isFinite(date.getTime()) ? date.toISOString() : undefined,
      author: author ? DomUtils.textContent(author) : undefined,
      npmUrl: `https://www.npmjs.com/package/${name}`,
      repository: link("repo"),
    });
  }
  if (total && !packages.length) throw new Error("Invalid Pi package cards");
  return { packages, total, hasMore, source: "pi" };
}

const npmItem = z.object({
  downloads: z.object({ monthly: z.number() }).optional(),
  package: z.object({
    name: z.string().regex(npmPackageName),
    version: z.string().optional(),
    description: z.string().optional(),
    date: z.string().optional(),
    keywords: z.array(z.string()).optional(),
    author: z.union([z.string(), z.object({ name: z.string().optional() })]).nullish(),
    publisher: z.object({ username: z.string().optional() }).optional(),
    links: z
      .object({ homepage: z.string().optional(), repository: z.string().optional() })
      .optional(),
  }),
});

async function npmSearch({ query, type, sort }: PiGalleryQuery): Promise<PiGallerySearchResult> {
  const url = new URL("https://registry.npmjs.org/-/v1/search");
  const category = type === "all" ? undefined : type;
  url.searchParams.set(
    "text",
    ["keywords:pi-package", query?.trim(), category].filter(Boolean).join(" "),
  );
  url.searchParams.set("size", "250");
  const data = z.object({ objects: z.array(z.unknown()) }).parse(await (await request(url)).json());
  const packages: PiGalleryPackage[] = [];
  for (const entry of data.objects) {
    const item = npmItem.safeParse(entry);
    if (!item.success) continue;
    const { package: pkg, downloads } = item.data;
    const keywords = pkg.keywords ?? [];
    if (
      category &&
      !keywords.some((keyword) =>
        keyword
          .toLowerCase()
          .split(/[-_]/)
          .some((word) => word === category || word === category + "s"),
      )
    )
      continue;
    packages.push({
      name: pkg.name,
      source: `npm:${pkg.name}`,
      version: pkg.version ?? "",
      description: pkg.description ?? "",
      keywords,
      date: pkg.date,
      downloads: downloads?.monthly ?? 0,
      author:
        (typeof pkg.author === "string" ? pkg.author : pkg.author?.name) ?? pkg.publisher?.username,
      npmUrl: `https://www.npmjs.com/package/${pkg.name}`,
      homepage: pkg.links?.homepage,
      repository: pkg.links?.repository,
    });
  }
  packages.sort((a, b) => {
    const byName = a.name.localeCompare(b.name, "en");
    if (sort === "name") return byName;
    if (sort === "recent")
      return (Date.parse(b.date ?? "") || 0) - (Date.parse(a.date ?? "") || 0) || byName;
    return (b.downloads ?? 0) - (a.downloads ?? 0) || byName;
  });
  return { packages, total: packages.length, hasMore: false, source: "npm" };
}

export async function searchGallery(params: PiGalleryQuery = {}): Promise<PiGallerySearchResult> {
  try {
    return await catalog(params);
  } catch (error) {
    // 目录偶尔返回验证页。翻页不能拼入另一来源，否则会破坏全局排序。
    if ((params.page ?? 1) > 1) throw error;
    return npmSearch(params);
  }
}
