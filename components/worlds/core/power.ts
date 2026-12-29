import { quality } from "./quality";

/** Drawing without a graphics card at all. */
const none = /swiftshader|llvmpipe|softpipe|basic render/i;
let weak: boolean | undefined;

/** Little memory to keep large pictures in: phones, and very small computers. */
function isSmall() {
  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & {
    deviceMemory?: number;
  };
  return (
    (hardwareConcurrency > 0 && hardwareConcurrency <= 2) ||
    (!!deviceMemory && deviceMemory <= 4) ||
    matchMedia("(pointer: coarse) and (hover: none)").matches
  );
}

function hasNoCard() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(
    gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
  );
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return none.test(name);
}

/**
 * Whether a world should use its smaller pictures and shorter shaders. The name
 * of a graphics card says little about its speed, and a laptop with two of them
 * often names the one it does not use. The gate has already shown how fast this
 * one is by the time a world is chosen, so that is what counts. How large the
 * picture is drawn is decided apart from this, see quality.ts.
 */
export function isWeak() {
  return (weak ??= isSmall() || quality.share.still < 0.7 || hasNoCard());
}
