import Pages from "./Pages";

/** What is left when a browser cannot draw the worlds. */
export default function Unavailable() {
  return (
    <section className="worlds worlds-plain">
      <h1>Anas Masti</h1>
      <p>
        The 3D worlds could not be loaded. Try again, or read the pages instead.
      </p>
      <button onClick={() => window.location.reload()}>Try again</button>
      <Pages />
    </section>
  );
}
