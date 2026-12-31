import { useEffect, useId, useRef, useState } from "react";
import { FiEdit2 } from "react-icons/fi";
import { useCompany } from "../hooks/useCompany";
import { longest } from "../model/names";

export type Identity = {
  name: string;
  /** The last wish could not be granted. */
  refused: boolean;
  /** Nobody sees this visitor, and they see nobody. */
  alone: boolean;
  onName: (name: string) => void;
  onAlone: (alone: boolean) => void;
};

/** What the others call this visitor, and whether there are others. */
export function NameField({ name, refused, alone, onName, onAlone }: Identity) {
  const [draft, setDraft] = useState(name);
  // The server may have had its own idea of a name.
  const [given, setGiven] = useState(name);
  if (given !== name) {
    setGiven(name);
    setDraft(name);
  }
  const note = useId();
  const commit = () => {
    const wish = draft.trim();
    if (wish && wish !== name) onName(wish);
    else setDraft(name);
  };
  return (
    <fieldset className="worlds-identity">
      <legend>Your name</legend>
      <input
        value={draft}
        maxLength={longest}
        aria-label="Your name"
        aria-describedby={note}
        aria-invalid={refused}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        dir="auto"
        onChange={({ target }) => setDraft(target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          event.currentTarget.blur();
        }}
      />
      <p id={note} role={refused ? "alert" : undefined}>
        {refused
          ? `That name cannot be used here. You are ${name}.`
          : "Other visitors see it, and where you are in these worlds."}
      </p>
      <label className="worlds-piece">
        <input
          type="checkbox"
          checked={!alone}
          onChange={({ target }) => onAlone(!target.checked)}
        />
        <span>{alone ? "Meet other visitors" : "Meeting other visitors"}</span>
      </label>
    </fieldset>
  );
}

/** The corner of the gate that says who one is, and how many others are here. */
export default function Callsign(identity: Identity) {
  const { name, alone } = identity;
  const count = useCompany().length;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [open]);
  if (!name) return null;
  return (
    <div
      ref={root}
      className="worlds-callsign"
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }}
    >
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        <FiEdit2 aria-hidden="true" />
        <span className="sr-only">Your name: </span>
        <span dir="auto">{name}</span>
        {!alone && count > 0 && (
          <span className="worlds-count">
            {count === 1 ? "1 other here" : `${count} others here`}
          </span>
        )}
      </button>
      {open && <NameField {...identity} />}
    </div>
  );
}
