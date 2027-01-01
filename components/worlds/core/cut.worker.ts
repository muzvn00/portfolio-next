import { cut, type Shape } from "./cut";

/** Takes shapes apart beside the page, which goes on drawing. */
addEventListener("message", ({ data }: MessageEvent<Shape & { id: number }>) =>
  postMessage({ id: data.id, done: cut(data) })
);
