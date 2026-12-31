import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "motion/react";
import { FiX } from "react-icons/fi";

/** The sheet that opens beside the visitor. It takes the focus. */
export default function Sheet({
  label,
  kind,
  className = "",
  onClose,
  children,
}: {
  label: string;
  kind?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => sheet.current?.focus({ preventScroll: true }), []);
  return (
    <motion.section
      ref={sheet}
      tabIndex={-1}
      className={`worlds-panel ${className}`.trim()}
      data-kind={kind}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0, transition: { delay: 0.35 } }}
      exit={{ opacity: 0, y: 12, transition: { duration: 0.25 } }}
      aria-label={label}
    >
      <button className="worlds-close" onClick={onClose} aria-label="Close">
        <FiX aria-hidden="true" />
      </button>
      {children}
    </motion.section>
  );
}
