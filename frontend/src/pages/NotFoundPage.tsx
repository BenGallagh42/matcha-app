import { Link } from 'react-router-dom';
import { useLocation } from 'react-router-dom';

export default function NotFoundPage() {
  const location = useLocation();

  return (
    <div className="py-16">
      <h1 className="font-display text-3xl font-semibold text-ink">No page here</h1>
      <p className="mt-3 max-w-prose text-sm text-stone">
        Nothing is routed to{' '}
        <span className="font-mono text-ink">{location.pathname}</span>. The link may be out of date,
        or the address may have a typo in it.
      </p>
      <Link
        to="/browse"
        className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-transform duration-150 hover:bg-matcha-deep active:scale-[0.97]"
      >
        Go to Browse
      </Link>
    </div>
  );
}
