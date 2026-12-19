import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Five stars, `stars` of them filled. Read out as one phrase, not five icons. */
export function ReviewStars({ stars, className }: { stars: number; className?: string }) {
  return (
    <span role="img" aria-label={`${stars} out of 5 stars`} className={cn("inline-flex gap-0.5", className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden="true" className={cn("h-4 w-4", n <= stars ? "fill-current" : "opacity-30")} />
      ))}
    </span>
  );
}
