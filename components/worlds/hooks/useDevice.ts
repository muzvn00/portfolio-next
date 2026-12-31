import { useEffect, useState } from "react";

/** What the visitor holds in their hands, and whether they look at the page. */
export function useDevice() {
  const [touch, setTouch] = useState(false);
  const [letters, setLetters] = useState("W A S D");
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const visibility = () => setAwake(!document.hidden);
    const frame = requestAnimationFrame(() => {
      setTouch(window.matchMedia("(pointer: coarse)").matches);
      // The same four keys have other names on a French or Moroccan keyboard.
      const { keyboard } = navigator as Navigator & {
        keyboard?: { getLayoutMap(): Promise<Map<string, string>> };
      };
      void keyboard
        ?.getLayoutMap()
        .then((map) =>
          setLetters(
            ["KeyW", "KeyA", "KeyS", "KeyD"]
              .map((code) => map.get(code)?.toUpperCase() ?? code.slice(3))
              .join(" ")
          )
        )
        .catch(() => {});
    });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  return { touch, letters, awake };
}
