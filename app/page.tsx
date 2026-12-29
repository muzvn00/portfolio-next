import type { Metadata } from "next";
import Worlds from "../components/worlds/Worlds";
import { socials } from "../lib/catalog/socials";
import { siteUrl } from "../lib/site";
export const metadata: Metadata = { title: { absolute: "Anas Galaxy" } };
/** Tells search engines whose site this is. */
const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: "Anas Masti",
  alternateName: "Muzvn00",
  url: siteUrl,
  jobTitle: "Full-Stack JavaScript Engineer",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Casablanca",
    addressCountry: "MA",
  },
  sameAs: socials.map(({ href }) => href),
};
export default function HomePage() {
  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(person) }}
      />
      <link
        rel="preload"
        href="/fonts/cinzel.woff2"
        as="font"
        type="font/woff2"
        crossOrigin="anonymous"
      />
      <Worlds />
    </main>
  );
}
