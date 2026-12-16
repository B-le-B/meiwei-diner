import type { MenuDish } from "@/lib/types";

export default function DishThumb({
  dish,
  className = "h-24 w-24",
  big = false,
}: {
  dish: Pick<MenuDish, "emoji" | "imageUrl" | "name">;
  className?: string;
  big?: boolean;
}) {
  if (dish.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={dish.imageUrl} alt={dish.name} className={`${className} rounded-2xl object-cover`} />;
  }
  return (
    <div
      className={`${className} flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-100 to-amber-50 ${
        big ? "text-7xl" : "text-5xl"
      }`}
    >
      {dish.emoji}
    </div>
  );
}
