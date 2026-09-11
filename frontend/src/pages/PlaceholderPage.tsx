/**
 * Honest stand-in for routes that exist in the router but have no screen yet.
 *
 * Deliberately not faked with dummy content: a placeholder that looks finished
 * hides how much is left, and makes it easy to ship a dead route by accident.
 */

export default function PlaceholderPage({ title, summary }: { title: string; summary: string }) {
  return (
    <div className="py-10">
      <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
      <p className="mt-3 max-w-prose text-sm text-stone">{summary}</p>
      <p className="mt-6 inline-block rounded-lg border border-dashed border-line px-3 py-2 text-sm text-stone">
        Not built yet. The route, the shell and the API calls behind it are ready.
      </p>
    </div>
  );
}
