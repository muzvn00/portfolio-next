import { afterEach, expect, it, vi } from "vitest";
import { fetchMediumPosts } from "../lib/feeds/medium";

afterEach(() => vi.unstubAllGlobals());

it("keeps HTTPS publication links and drops unsafe destinations from the feed", async () => {
  const links = [
    "https://publication.example/article?source=rss",
    "javascript:void(0)",
    "https://reader:password@publication.example/article",
    "https://",
  ];
  const feed = links
    .map(
      (link) =>
        `<item><title><![CDATA[Node.js & PM2]]></title><link>${link}</link><content:encoded><![CDATA[<img src="data:text/plain,test">]]></content:encoded></item>`
    )
    .join("");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(`<rss version="2.0"><channel>${feed}</channel></rss>`)
      )
  );
  expect(await fetchMediumPosts()).toEqual([
    {
      title: "Node.js & PM2",
      link: "https://publication.example/article",
      image: "",
      date: "",
    },
  ]);
});

it("shows a story's own picture, never the invisible one that counts readers", async () => {
  const counter =
    '<img src="https://medium.com/_/stat?event=post.clientViewed" width="1" height="1">';
  const picture = "https://cdn-images-1.medium.com/max/1024/1*a.png";
  const item = (content: string) =>
    `<item><title>Story</title><link>https://anasmasti.medium.com/story</link><content:encoded><![CDATA[${content}]]></content:encoded></item>`;
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        new Response(
          `<rss version="2.0"><channel>${item(counter)}${item(`<img alt="" src="${picture}">${counter}`)}</channel></rss>`
        )
      )
  );
  expect((await fetchMediumPosts()).map(({ image }) => image)).toEqual([
    "",
    picture,
  ]);
});
