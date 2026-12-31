import { AnimatePresence, motion } from "motion/react";

/** The name of a place, for a moment, whenever the visitor walks into one. */
export default function Area({ id, name }: { id: string; name?: string }) {
  return (
    <AnimatePresence mode="wait">
      {name && (
        <motion.p
          key={id}
          className="worlds-area"
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: [0, 1, 1, 0], x: 0 }}
          transition={{
            opacity: { duration: 4.5, times: [0, 0.14, 0.8, 1] },
            x: { duration: 0.8 },
          }}
        >
          {name}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
