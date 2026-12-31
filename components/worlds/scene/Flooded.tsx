import { Suspense } from "react";
import { Lightformer } from "@react-three/drei";
import { isWeak } from "../core/power";
import Baked from "./Baked";
import Cat from "./Cat";
import Current from "./Current";
import { Dust, Rain, Steam, Steps, Stream } from "./Life";
import Petals from "./Petals";
import Screen from "./Screen";
import Stones from "./Stones";
import Water from "./Water";
import Wordmark from "./Wordmark";

/** Strips of light only the metal can see. */
export function NightLights() {
  return (
    <>
      <Lightformer
        form="rect"
        intensity={0.3}
        color="#a9cdf0"
        position={[2, 5, 18]}
        scale={[34, 9, 1]}
        target={[0, 3, 0]}
      />
      <Lightformer
        form="rect"
        intensity={7}
        color="#d8ecff"
        position={[0, 9, 14]}
        scale={[26, 2, 1]}
        target={[0, 4, 0]}
      />
      <Lightformer
        form="rect"
        intensity={3.5}
        color="#39c3f2"
        position={[-14, 3, 6]}
        scale={[3, 12, 1]}
        target={[0, 2, 0]}
      />
      <Lightformer
        form="rect"
        intensity={3}
        color="#ff8a3c"
        position={[12, -3, 10]}
        scale={[10, 1.6, 1]}
        target={[0, 2, 0]}
      />
    </>
  );
}

/** The two pots of the cart, see yatai() in scripts/worlds/muzvn00.py. */
const pots: [number, number, number][] = [
  [-7.53, 1.3, -27.13],
  [-7.09, 1.3, -27.64],
];

export default function Flooded({ motion }: { motion: boolean }) {
  const rest = isWeak();
  return (
    <>
      <Water motion={motion} />
      <Baked name="street" />
      <Baked name="night" />
      <Suspense fallback={null}>
        <Baked name="booth" />
        <Baked name="bamboo" sway={motion} />
        <Baked name="corner" />
        {/* The best seat at the ramen cart is taken. */}
        <Cat world="muzvn00" at={[-5.36, 0.545, -27.18]} facing={0.5} />
      </Suspense>
      <Screen
        image="/images/stray.jpg"
        at={[6.6, 2.5, -11.6]}
        width={5}
        yaw={-0.2}
      />
      <Screen
        image="/images/limbo.jpg"
        at={[-7.6, 2.3, -14.2]}
        width={4.2}
        yaw={0.42}
      />
      <Suspense fallback={null}>
        <Wordmark />
      </Suspense>
      <Current />
      <Stones />
      <Steam at={pots} />
      <Petals
        count={rest ? 40 : 90}
        at={[5.6, 0.1, -34]}
        colors={["#d98ba0", "#f6d3da"]}
      />
      {motion && <Rain count={rest ? 500 : 1500} />}
      <Stream from="#5fb9e8" to="#ff9a5a" />
      <Dust count={rest ? 80 : 220} color="#ffb070" wind={[0.16, 0.1, 0.1]} />
      <Steps color="#a9dcf5" wet />
    </>
  );
}
