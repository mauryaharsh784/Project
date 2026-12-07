import type { Product } from "@/lib/types";
import { ProductCard } from "./ProductCard";
import { ProductCardSkeleton } from "@/components/ui/Skeleton";

export function ProductGrid({ products, loading, count = 2 }: { products: Product[]; loading?: boolean; count?: number }) {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      {loading ? Array.from({ length: count }, (_, i) => <ProductCardSkeleton key={i} />) : products.map((p) => <ProductCard key={p._id} product={p} />)}
    </div>
  );
}
