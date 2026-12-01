import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ArrowLeft, ChevronRight, Home, Package } from "lucide-react";
import { cache } from "react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { productPath } from "@/lib/productPath";
import {
  calculateProductDiscountAmount,
  getCheckoutProductDiscount,
} from "@/lib/productPricing";
import { sanitizeText } from "@/lib/sanitize";
import ProductActions from "./ProductActions";

const siteUrl = "https://selenitecare.com";
const storeName = "Selenite Care";

type PageProps = { params: Promise<{ slug: string }> };

const formatPrice = (price: number) =>
  `${price.toLocaleString("en-BD", { maximumFractionDigits: 2 })} BDT`;
const priceAfterDiscount = (price: number, percent: number) =>
  price - calculateProductDiscountAmount(price, percent);

const loadProduct = cache(async (segment: string) => {
  const bySlug = await db.product.findUnique({ where: { slug: segment } });
  const product = bySlug ?? await db.product.findUnique({ where: { id: segment } });

  if (!product?.isVisible) notFound();
  if (product.slug && segment !== product.slug) {
    permanentRedirect(productPath(product.slug));
  }

  return product;
});

function imageUrl(source: string | null) {
  if (!source?.trim()) return null;
  try {
    const url = new URL(source, siteUrl);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

function productDescription(product: Awaited<ReturnType<typeof loadProduct>>) {
  return sanitizeText(product.description ?? "").replace(/\s+/g, " ").slice(0, 160)
    || `Shop ${product.name} at ${storeName}.`;
}

function ProductPhoto({ src, name, sizes }: { src: string | null; name: string; sizes: string }) {
  const image = imageUrl(src);
  return (
    <div className="relative grid aspect-square place-items-center overflow-hidden rounded-lg border border-[#B87B68]/20 bg-white dark:bg-[#242220]">
      {image ? (
        <Image src={image} alt={name} fill sizes={sizes} unoptimized className="object-contain" />
      ) : (
        <Package size={40} aria-hidden="true" className="text-[#B87B68]" />
      )}
    </div>
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const product = await loadProduct((await params).slug);
  const url = `${siteUrl}${productPath(product.slug || product.id)}`;
  const title = `${product.name} | ${storeName}`;
  const description = productDescription(product);
  const image = imageUrl(product.image) ?? `${siteUrl}/logo-512x512.png`;

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: product.slug ? undefined : { index: false },
    openGraph: { title, description, url, images: [image] },
  };
}

export default async function ProductPage({ params }: PageProps) {
  const product = await loadProduct((await params).slug);
  const session = await auth();
  const [discount, related] = await Promise.all([
    getCheckoutProductDiscount(session?.user?.id),
    db.product.findMany({
      where: {
        id: { not: product.id },
        type: product.type,
        isVisible: true,
        slug: { not: null },
      },
      select: { id: true, slug: true, name: true, image: true, price: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 4,
    }),
  ]);
  const displayPrice = priceAfterDiscount(product.price, discount.percent);
  const url = `${siteUrl}${productPath(product.slug || product.id)}`;
  const image = imageUrl(product.image);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: productDescription(product),
    image: image ? [image] : undefined,
    brand: { "@type": "Brand", name: storeName },
    sku: product.id,
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "BDT",
      price: priceAfterDiscount(product.price, discount.globalPercent).toFixed(2),
    },
  };

  return (
    <main className="bg-background px-4 py-6 text-foreground sm:px-6 sm:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto max-w-6xl">
        <nav aria-label="Breadcrumb" className="mb-6 border-b border-[#B87B68]/25 pb-3 text-sm">
          <ol className="flex items-center gap-2 sm:gap-3">
            <li className="shrink-0">
              <Link
                href="/"
                aria-label="Home"
                title="Home"
                className="inline-flex size-11 items-center justify-center rounded-md border border-[#B87B68]/35 text-[#884F38] transition-colors hover:bg-[#B87B68]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B87B68] dark:text-[#E4B8AA]"
              >
                <Home size={16} aria-hidden="true" />
              </Link>
            </li>
            <li className="flex shrink-0 items-center gap-2 sm:gap-3">
              <ChevronRight size={14} aria-hidden="true" className="text-foreground/40" />
              <Link
                href="/products"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-[#B87B68]/10 px-2.5 font-semibold text-[#884F38] transition-colors hover:bg-[#B87B68]/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B87B68] dark:text-[#E4B8AA] sm:px-3"
              >
                <span className="underline decoration-[#B87B68]/70 underline-offset-4">All products</span>
              </Link>
            </li>
            <li aria-current="page" className="flex min-w-0 items-center gap-2 sm:gap-3">
              <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-foreground/40" />
              <span className="min-w-0 [overflow-wrap:anywhere] font-semibold leading-5 text-foreground">
                {product.name}
              </span>
            </li>
          </ol>
        </nav>

        <div className="grid items-start gap-5 md:grid-cols-2 md:gap-12">
          <div className="mx-auto w-full max-w-[220px] sm:max-w-[280px] md:max-w-none">
            <ProductPhoto
              src={product.image}
              name={product.name}
              sizes="(max-width: 639px) 220px, (max-width: 767px) 280px, 560px"
            />
          </div>
          <div className="min-w-0 space-y-5">
            <header>
              <span className="inline-block rounded-md bg-[#B87B68]/15 px-2 py-1 text-xs font-semibold uppercase">
                {product.type}
              </span>
              <h1 className="mt-3 break-words font-serif text-3xl font-semibold sm:text-4xl">{product.name}</h1>
            </header>

            <div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl font-semibold">{formatPrice(displayPrice)}</span>
                {displayPrice < product.price && (
                  <del className="text-sm text-foreground/65">{formatPrice(product.price)}</del>
                )}
              </div>
              {displayPrice < product.price && (
                <p className="mt-1 text-sm text-[#884F38] dark:text-[#E4B8AA]">{discount.label} ({discount.percent}%)</p>
              )}
            </div>

            <ProductActions
              product={{ id: product.id, slug: product.slug, name: product.name, price: product.price, type: product.type }}
              displayPrice={displayPrice}
              url={url}
            />

            {product.skinType && (
              <p className="break-words text-sm"><strong>Skin type:</strong> {product.skinType}</p>
            )}
            {product.description && (
              <section className="border-t border-[#B87B68]/25 pt-4">
                <h2 className="text-base font-semibold">Description</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground/75">{product.description}</p>
              </section>
            )}
            {product.ingredients && (
              <section className="border-t border-[#B87B68]/25 pt-4">
                <h2 className="text-base font-semibold">Ingredients</h2>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground/75">{product.ingredients}</p>
              </section>
            )}
          </div>
        </div>

        {related.length > 0 && (
          <section className="mt-12 border-t border-[#B87B68]/25 pt-6">
            <h2 className="mb-4 font-serif text-2xl font-semibold">Related Products</h2>
            <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {related.map((item) => item.slug && (
                <li key={item.id} className="min-w-0">
                  <Link href={productPath(item.slug)} className="group block rounded-lg">
                    <ProductPhoto src={item.image} name={item.name} sizes="(max-width: 767px) 50vw, 280px" />
                    <p className="mt-2 break-words text-sm font-semibold group-hover:underline">{item.name}</p>
                    <p className="mt-1 text-sm text-foreground/70">{formatPrice(priceAfterDiscount(item.price, discount.percent))}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
