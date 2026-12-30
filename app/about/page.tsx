import type { Metadata } from "next";
import { Out } from "../../components/places/Out";
import Place from "../../components/places/Place";
import type { Link } from "../../lib/catalog/content";
import { getContent } from "../../services/content/getContent";
export const revalidate = 300;
export const metadata: Metadata = {
  title: "About",
  description:
    "Anas Masti, full-stack JavaScript engineer and Angular contributor based in Casablanca, Morocco.",
  alternates: { canonical: "/about" },
};
const Outs = ({ links }: { links: Link[] }) =>
  links.length > 0 && (
    <p className="outs">
      {links.map(({ label, href }) => (
        <Out key={href} href={href}>
          {label}
        </Out>
      ))}
    </p>
  );
export default async function AboutPage() {
  const [first, ...rest] = (await getContent()).about;
  return (
    <Place
      id="about"
      intro={
        <>
          <p className="place-lead">{first.text}</p>
          <Outs links={first.links} />
        </>
      }
    >
      {rest.map(({ id, title, text, links }) => (
        <section
          key={id}
          id={id}
          className="shelf"
          aria-labelledby={`${id}-title`}
        >
          <h2 id={`${id}-title`}>{title}</h2>
          <div className="skill">
            <p className="skill-say">{text}</p>
            <Outs links={links} />
          </div>
        </section>
      ))}
    </Place>
  );
}
