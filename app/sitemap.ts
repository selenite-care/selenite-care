import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { productPath } from "@/lib/productPath";
import { isOneTimeConsultationEnabled } from "@/lib/settings";

export const revalidate = 60;

const baseUrl = "https://selenitecare.com";

const staticPages: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}> = [
  { path: "", changeFrequency: "weekly", priority: 1 },
  { path: "/services", changeFrequency: "weekly", priority: 0.9 },
  { path: "/products", changeFrequency: "weekly", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
  { path: "/faq", changeFrequency: "monthly", priority: 0.6 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
  { path: "/landing", changeFrequency: "weekly", priority: 0.8 },
  { path: "/appointment", changeFrequency: "weekly", priority: 0.8 },
  { path: "/one-time-consultation", changeFrequency: "weekly", priority: 0.8 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const [consultationEnabled, posts, products] = await Promise.all([
    isOneTimeConsultationEnabled(),
    db.blogPost.findMany({
      where: { status: "PUBLISHED" },
      select: {
        slug: true,
        updatedAt: true,
      },
      orderBy: {
        updatedAt: "desc",
      },
    }),
    db.product.findMany({
      where: { isVisible: true, slug: { not: null } },
      select: { slug: true, updatedAt: true },
      orderBy: { slug: "asc" },
    }),
  ]);

  return [
    ...staticPages
      .filter(
        (page) => consultationEnabled || page.path !== "/one-time-consultation",
      )
      .map((page) => ({
        url: `${baseUrl}${page.path}`,
        lastModified: now,
        changeFrequency: page.changeFrequency,
        priority: page.priority,
      })),
    ...posts.map((post) => ({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: post.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...products.flatMap(({ slug, updatedAt }) =>
      slug
        ? [{
            url: `${baseUrl}${productPath(slug)}`,
            lastModified: updatedAt,
            changeFrequency: "weekly" as const,
            priority: 0.7,
          }]
        : [],
    ),
  ];
}
