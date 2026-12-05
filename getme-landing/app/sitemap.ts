import type { MetadataRoute } from "next";
import { isIndexable } from "@/lib/seo";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Section anchors are part of the homepage, not separate indexable pages.
  return isIndexable ? [{ url: `${site.url}/` }] : [];
}
