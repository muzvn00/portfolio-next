import { useCallback, useEffect, useState } from "react";
import type { Identity } from "../hud/Callsign";
import { plain, recallLook, rememberLook, type Look } from "../model/look";
import {
  recallAlone,
  recallName,
  rememberAlone,
  rememberName,
} from "../model/names";
import { recall, remember, type Secret } from "../model/secrets";
import { useAppearance } from "./useCompany";

/**
 * Who the visitor is: their name, their clothes and what they have found. All
 * of it is kept for the next visit, and shown to the others in the same place.
 */
export function useVisitor({
  place,
  here,
  awake,
}: {
  place: string;
  /** Whether there is a scene to be seen in. */
  here: boolean;
  awake: boolean;
}) {
  const [found, setFound] = useState<Secret[]>([]);
  const [look, setLook] = useState<Look>(plain);
  const [name, setName] = useState("");
  const [refused, setRefused] = useState(false);
  const [alone, setAlone] = useState(true);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setFound(recall());
      setLook(recallLook());
      setName(recallName());
      setAlone(recallAlone());
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const wear = useCallback((next: Look) => {
    setLook(next);
    rememberLook(next);
  }, []);
  const keep = useCallback(
    (secret: Secret) => {
      const all = [...found, secret];
      setFound(all);
      remember(all);
      // Whatever is found is put on, even by somebody who took one off before.
      if (secret === "mask" || secret === "sword")
        wear({ ...look, [secret]: true });
    },
    [found, look, wear]
  );
  /** The server has the last word, because everybody reads it. */
  const named = useCallback((given: string) => {
    setName(rememberName(given));
    setRefused(true);
  }, []);
  useAppearance(
    {
      name,
      place,
      look: {
        ...look,
        mask: look.mask && found.includes("mask"),
        sword: look.sword && found.includes("sword"),
      },
    },
    { on: here && !alone, awake },
    named
  );
  const identity: Identity = {
    name,
    refused,
    alone,
    onName: (next) => {
      setRefused(false);
      setName(rememberName(next));
    },
    onAlone: (next) => {
      setAlone(next);
      rememberAlone(next);
    },
  };
  return { found, look, identity, wear, keep };
}
