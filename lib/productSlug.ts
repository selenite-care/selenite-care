import { Prisma } from "@prisma/client";
import { slugify } from "./slugify";

export function productSlugBase(name: string): string {
  return slugify(name.normalize("NFKD").replace(/\p{M}/gu, "")) || "product";
}

export async function withUniqueProductSlug<T>(
  name: string,
  id: string,
  write: (slug: string) => Promise<T>,
  occupiedSlugs?: ReadonlySet<string>,
): Promise<{ slug: string; result: T }> {
  const base = productSlugBase(name);
  const shortId = slugify(id).replaceAll("-", "").slice(-8) || "item";

  for (let attempt = 0; ; attempt += 1) {
    const slug =
      attempt === 0
        ? base
        : attempt === 1
          ? `${base}-${shortId}`
          : `${base}-${shortId}-${attempt}`;

    if (occupiedSlugs?.has(slug)) continue;

    try {
      return { slug, result: await write(slug) };
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002" ||
        !Array.isArray(error.meta?.target) ||
        !error.meta.target.includes("slug")
      ) {
        throw error;
      }
    }
  }
}
