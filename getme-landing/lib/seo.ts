import { site } from "./site";

// Vercel previews should not compete with the production canonical URL.
export const isIndexable =
  process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview";

export const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${site.url}/#website`,
      name: site.name,
      url: `${site.url}/`,
      description: site.description,
      inLanguage: "en",
      about: { "@id": `${site.url}/#software` },
    },
    {
      "@type": "SoftwareSourceCode",
      "@id": `${site.url}/#software`,
      name: site.name,
      url: `${site.url}/`,
      description: site.description,
      image: `${site.url}${site.logo}`,
      codeRepository: site.repository,
      programmingLanguage: "Go",
      license: "https://www.gnu.org/licenses/agpl-3.0.en.html",
      runtimePlatform: "Linux, macOS",
      isAccessibleForFree: true,
    },
  ],
};
