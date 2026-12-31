import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import type { GameplayVideo } from "../../../lib/feeds/youtube";
import { rig } from "../core/rig";

/** The picture on the television. The scene says where its screen is. */
export default function Television({
  videos,
  onClose,
}: {
  videos: readonly GameplayVideo[];
  onClose: () => void;
}) {
  const [channel, setChannel] = useState(0);
  const set = useRef<HTMLDivElement>(null);
  const video = videos[channel] ?? videos[0];
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (!set.current) return;
      const { left, top, width, height } = rig.screen;
      Object.assign(set.current.style, {
        transform: `translate(${left}px, ${top}px)`,
        width: `${width}px`,
        height: `${height}px`,
      });
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="worlds-tv" aria-label="Television">
      <motion.div
        ref={set}
        className="worlds-tube"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9, duration: 0.5 }}
      >
        <iframe
          key={video.id}
          src={`https://www.youtube-nocookie.com/embed/${video.id}?rel=0&autoplay=1`}
          title={video.title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </motion.div>
      <div className="worlds-remote">
        {videos.slice(0, 5).map((item, index) => (
          <button
            key={item.id}
            onClick={() => setChannel(index)}
            aria-pressed={index === channel}
            aria-label={`Watch ${item.title}`}
          >
            <Image
              src={item.image}
              alt=""
              width={96}
              height={54}
              unoptimized={item.image.startsWith("https://")}
            />
            <span>{item.game ?? item.title}</span>
          </button>
        ))}
        <button onClick={onClose}>Turn off</button>
      </div>
    </section>
  );
}
