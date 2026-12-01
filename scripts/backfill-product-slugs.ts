import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { productSlugBase, withUniqueProductSlug } from "../lib/productSlug";

async function main() {
  const args = process.argv.slice(2);
  if (args.some((arg) => arg !== "--dry-run")) {
    throw new Error("Usage: tsx scripts/backfill-product-slugs.ts [--dry-run]");
  }
  const dryRun = args.includes("--dry-run");
  const prisma = new PrismaClient();

  try {
    const products = await prisma.product.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const occupied = new Set(
      products.flatMap(({ slug }) => (slug === null ? [] : [slug])),
    );
    let count = 0;
    let collisions = 0;

    for (const { id, name, slug: currentSlug } of products) {
      if (currentSlug !== null) continue;

      const { slug, result } = await withUniqueProductSlug(
        name,
        id,
        (candidate) =>
          dryRun
            ? Promise.resolve({ count: 1 })
            : prisma.product.updateMany({
                where: { id, slug: null },
                data: { slug: candidate },
              }),
        occupied,
      );

      if (!result.count) {
        console.log(`Skipped ${id}: product was removed or already has a slug.`);
        continue;
      }

      occupied.add(slug);
      count += 1;
      const base = productSlugBase(name);
      if (slug !== base) collisions += 1;
      console.log(
        `${id} ${JSON.stringify(name)} -> ${slug}${slug !== base ? ` (collision: ${base})` : ""}`,
      );
    }

    console.log(
      `${dryRun ? "Dry run (no writes): would assign" : "Assigned"} ${count} slug(s), ${collisions} collision(s).`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error("Product slug backfill failed:", error);
  process.exitCode = 1;
});
