import { product } from "@/config/product";

/** The mark is a bed seen from the side, inside an open ring. */
export function Brand() {
  return (
    <span className="flex items-center gap-3">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-9 fill-none stroke-brand-to stroke-2">
        <path strokeLinecap="round" d="M25.9 6.1a14 14 0 1 0 0 19.8" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 11v10M9 18h15v3M24 18v-1a3 3 0 0 0-3-3h-7v4" />
      </svg>
      <span className="bg-linear-to-r from-brand-from to-brand-to bg-clip-text font-brand text-3xl text-transparent">
        {product.name}
      </span>
    </span>
  );
}
