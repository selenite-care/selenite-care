"use client";

import { Share2, ShoppingBag } from "lucide-react";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useCart } from "@/components/cart/CartProvider";
import { trackAddToCart, trackViewItem } from "@/lib/analytics";

type Product = {
  id: string;
  slug: string | null;
  name: string;
  price: number;
  type: string;
};

export default function ProductActions({
  product,
  displayPrice,
  url,
}: {
  product: Product;
  displayPrice: number;
  url: string;
}) {
  const { addItem } = useCart();
  const lastViewed = useRef<string | null>(null);
  const { id, name, price, type } = product;

  useEffect(() => {
    if (lastViewed.current === id) return;
    lastViewed.current = id;
    trackViewItem({ id, name, price: displayPrice, category: type });
  }, [id, name, displayPrice, type]);

  function addToCart() {
    addItem({ productId: id, slug: product.slug, name, price, type });
    trackAddToCart({ id, name, price: displayPrice, category: type, quantity: 1 });
  }

  async function share() {
    try {
      if (navigator.share) {
        await navigator.share({ title: name, url });
        return;
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
    }

    try {
      await navigator.clipboard.writeText(url);
      toast.success("Product link copied");
    } catch {
      toast.error("Could not copy the product link.");
    }
  }

  return (
    <div className="flex gap-3">
      <button
        type="button"
        onClick={addToCart}
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md bg-[#2B2B2B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#884F38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B87B68] dark:bg-[#E4B8AA] dark:text-[#241713] dark:hover:bg-[#F0CDC1] sm:flex-none"
      >
        <ShoppingBag size={18} aria-hidden="true" />
        Add to Cart
      </button>
      <button
        type="button"
        onClick={() => void share()}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-[#B87B68]/50 text-foreground hover:bg-[#B87B68]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B87B68]"
        aria-label="Share product"
        title="Share product"
      >
        <Share2 size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
