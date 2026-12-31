import { tags } from "../core/company";
import { useNeighbours } from "../hooks/useCompany";

/** The names over the heads of the others. scene/Others.tsx moves them. */
export default function Tags({ here }: { here: string }) {
  const others = useNeighbours(({ place }) => place === here);
  return (
    <div className="worlds-tags">
      {others.map(({ id, name }) => (
        <span
          key={id}
          ref={(element) => {
            if (element) tags.set(id, element);
            else tags.delete(id);
          }}
        >
          <b dir="auto">{name}</b>
        </span>
      ))}
    </div>
  );
}
