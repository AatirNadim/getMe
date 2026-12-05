import Image from "next/image";
import Link from "next/link";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export function BrandIcon({
  size = 32,
  priority = false,
}: {
  size?: number;
  priority?: boolean;
}) {
  return (
    <Image
      src={site.logo}
      alt=""
      width={size}
      height={size}
      priority={priority}
      className="rounded-md"
    />
  );
}

export default function Brand({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <Link
      href="/"
      aria-label="getMe home"
      className={cn(
        "inline-flex items-center gap-2.5 font-display font-extrabold tracking-tight text-blue-950 dark:text-white",
        className,
      )}
    >
      <BrandIcon priority={priority} />
      <span>{site.name}</span>
    </Link>
  );
}
