import { useEffect, useState, useSyncExternalStore } from "react";
import {
  appear,
  everybody,
  nobodyYet,
  vanish,
  watch,
  type Me,
  type Someone,
} from "../core/company";
import { isWeak } from "../core/power";

/** A page nobody looks at says goodbye after this long. */
const patience = 30_000;

/** Lets the others see this visitor, for as long as the page is looked at. */
export function useAppearance(
  { name, look, place }: Me,
  { on, awake }: { on: boolean; awake: boolean },
  onNamed: (name: string) => void
) {
  const [asleep, setAsleep] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setAsleep(!awake), awake ? 0 : patience);
    return () => clearTimeout(timer);
  }, [awake]);
  const here = on && !asleep && !!name;
  // Only what is worn counts, not the object that says so.
  const worn = JSON.stringify(look);
  useEffect(() => {
    if (here)
      appear({ name, look: JSON.parse(worn) as Me["look"], place }, onNamed);
  }, [here, name, worn, place, onNamed]);
  useEffect(() => (here ? vanish : undefined), [here]);
}

/** Everybody else, wherever they are. */
export const useCompany = () =>
  useSyncExternalStore(watch, everybody, nobodyYet);

/** Those who can be seen from a place. A slow machine draws fewer. */
export function useNeighbours(seen: (someone: Someone) => boolean) {
  return useCompany()
    .filter(seen)
    .slice(0, isWeak() ? 6 : 12);
}
