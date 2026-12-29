import type { Metadata } from "next";
import Link from "next/link";
import Pages from "../components/worlds/hud/Pages";
export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return (
    <main className="worlds worlds-plain">
      <h1>This page does not exist</h1>
      <p>It may have moved. Everything on the site starts here.</p>
      <Link href="/">Home</Link>
      <Pages />
    </main>
  );
}
