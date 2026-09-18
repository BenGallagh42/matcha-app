/**
 * Someone else's profile.
 *
 * Opening this page records a visit server-side and bumps their fame rating, so
 * it must only ever be fetched when the user genuinely opened it - never to
 * prefetch or preview.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  CaretLeftIcon,
  CaretRightIcon,
  HeartIcon,
  HeartBreakIcon,
  ProhibitIcon,
  ChatCircleIcon,
  WarningIcon,
  MapPinIcon,
  StarIcon,
} from '@phosphor-icons/react';
import * as profilesApi from '@/api/profiles.api';
import * as interactionsApi from '@/api/interactions.api';
import { ApiError } from '@/api/client';
import { isValidUserId } from '@/lib/validation';
import { neighbours } from '@/lib/browseList';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { PhotoGallery } from '@/components/PhotoGallery';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { formatDistance } from '@/lib/distance';
import { formatLastSeen } from '@/lib/time';
import type { Profile } from '@/types/ui.types';

type Dialog = 'block' | 'report' | 'unlike' | null;

/** Stored values are free text, so unexpected ones are shown rather than hidden. */
/** One arrow. Rendered disabled rather than removed, so the pair never shifts. */
function ProfileStep({
  to,
  label,
  className,
}: {
  to: number | null;
  label: string;
  className: string;
}) {
  const shared =
    'absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-stone shadow-sm transition-[transform,color,border-color] duration-150 md:flex';
  const isNext = label.startsWith('Next');

  if (to === null) {
    return (
      <span aria-hidden="true" className={`${shared} ${className} opacity-30`}>
        {isNext ? <CaretRightIcon size={18} /> : <CaretLeftIcon size={18} />}
      </span>
    );
  }

  return (
    <Link
      to={`/users/${to}`}
      aria-label={label}
      className={`${shared} ${className} hover:border-matcha hover:text-matcha-deep active:scale-[0.94]`}
    >
      {isNext ? <CaretRightIcon size={18} /> : <CaretLeftIcon size={18} />}
    </Link>
  );
}

function describeGender(gender: string | null): string {
  if (gender === 'female') return 'Woman';
  if (gender === 'male') return 'Man';
  if (gender === 'other') return 'Another gender';
  return gender ?? 'Not stated';
}

function describePreference(preference: string | null): string {
  if (preference === 'female') return 'Women';
  if (preference === 'male') return 'Men';
  // The backend treats an unset preference as bisexual, so say so rather than
  // leaving a blank that looks like missing data.
  if (preference === 'bisexual' || preference === null) return 'Everyone';
  return preference;
}

export default function UserProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const targetId = Number(userId);
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const { onlineUserIds } = useSocket();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reportReason, setReportReason] = useState('');
  /** Reporting and blocking are separate actions; most people want both at once. */
  const [blockWithReport, setBlockWithReport] = useState(true);
  /** Reflects a like made just now, since nothing is re-fetched after an action. */
  const [likeSentThisVisit, setLikeSentThisVisit] = useState(false);
  /** The profile payload carries no block flag, so it comes from the block list. */
  const [isBlocked, setIsBlocked] = useState(false);
  /** Ids either side of this one in the list you were browsing, if any. */
  const [siblings, setSiblings] = useState<{ previous: number | null; next: number | null }>({
    previous: null,
    next: null,
  });

  // Fetching this page logs a profile visit. React StrictMode runs effects twice
  // in development, which would record two visits and inflate their fame rating,
  // so the fetch is fired once per target id.
  const fetchedFor = useRef<number | null>(null);

  /** Where a touch began, so a swipe can be told from a scroll or a tap. */
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const fresh = await profilesApi.getProfileById(targetId, signal);
      setProfile(fresh);

      // Without this the page offers "Block" to someone already blocked, and a
      // Like the server will refuse. A failure here only costs the distinction,
      // so it must not take the profile down with it.
      try {
        const blocked = await interactionsApi.getBlockedUsers(signal);
        setIsBlocked(blocked.some((entry) => entry.userId === targetId));
      } catch {
        setIsBlocked(false);
      }
    },
    [targetId]
  );

  useEffect(() => {
    setSiblings(neighbours(targetId));
  }, [targetId]);

  // Left and right walk the list, the way a gallery does. Ignored while typing,
  // so the report dialog's textarea is not hijacked.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const el = document.activeElement;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      const to = event.key === 'ArrowLeft' ? siblings.previous : siblings.next;
      if (to !== null) navigate(`/users/${to}`);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [siblings, navigate]);

  useEffect(() => {
    if (!isValidUserId(targetId)) {
      setLoadError('That profile address is not valid.');
      setLoading(false);
      return;
    }
    if (fetchedFor.current === targetId) return;
    fetchedFor.current = targetId;

    setLoading(true);
    setLoadError(null);

    // Deliberately not aborted on cleanup. The guard above already limits this to
    // one request per profile, so aborting would cancel the only fetch that will
    // ever run - under StrictMode the first pass gets cancelled and the second
    // returns early, leaving the page permanently empty. There is nothing to save
    // by cancelling either: the visit is recorded the moment the request reaches
    // the server, whether or not we are still listening for the answer.
    load()
      .catch((err: unknown) => {
        setLoadError(err instanceof Error ? err.message : 'This profile could not be loaded.');
      })
      .finally(() => setLoading(false));
  }, [targetId, load]);

  /**
   * Runs an interaction.
   *
   * Deliberately does NOT re-fetch the profile afterwards. `getProfileById` records
   * a visit every time it is called, so refreshing after each action would count a
   * phantom view for every like and unlike, inflating both the view list and the
   * fame rating that is derived from it. Each action already returns enough to
   * update the state locally.
   */
  async function run(action: () => Promise<unknown>, successNotice?: string) {
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await action();
      if (successNotice) setNotice(successNotice);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'That action failed and gave no reason.'
      );
    } finally {
      setBusy(false);
      setDialog(null);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="aspect-[4/5] animate-pulse rounded-xl bg-matcha-soft" />
        <div className="flex flex-col gap-3">
          <div className="h-9 w-2/3 animate-pulse rounded bg-matcha-soft" />
          <div className="h-4 w-1/2 animate-pulse rounded bg-matcha-soft" />
          <div className="mt-4 h-24 animate-pulse rounded bg-matcha-soft" />
        </div>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="py-12">
        <h1 className="font-display text-3xl font-medium text-ink">Profile unavailable</h1>
        <p className="mt-3 max-w-prose text-sm text-stone">
          {loadError ?? 'This profile could not be loaded.'}
        </p>
        <Link
          to="/browse"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-transform duration-150 active:scale-[0.97]"
        >
          Back to browsing
        </Link>
      </div>
    );
  }

  const isOnline = onlineUserIds.has(profile.userId) || profile.isOnline;
  const iHaveAvatar = me?.pictures.some((picture) => picture.isProfilePicture) ?? false;

  // The backend now sends `hasLikedTarget`, so a one-sided like survives a reload
  // and the visit-scoped workaround is gone. `likeSentThisVisit` remains only to
  // reflect a like made just now, since nothing is re-fetched after the action.
  const theyLikeMe = profile.hasLikedViewer ?? false;
  const connected = profile.isConnected ?? false;
  const iLikeThem = connected || (profile.hasLikedTarget ?? false) || likeSentThisVisit;

  const myTags = new Set(me?.tags ?? []);
  const shared = profile.tags.filter((tag) => myTags.has(tag));

  // Computed server-side and sent as `distance`. The browser cannot work it out
  // any more, and should not: other people's coordinates are no longer sent, which
  // is the point.
  const distance = profile.distance ?? null;

  const hasSiblings = siblings.previous !== null || siblings.next !== null;

  // Swiping left moves forward, as in any gallery. The horizontal travel has to
  // beat the vertical by a clear margin, otherwise scrolling the page would
  // change profile under the reader's thumb.
  function onTouchStart(event: React.TouchEvent) {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }

  function onTouchEnd(event: React.TouchEvent) {
    const start = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;

    const to = dx < 0 ? siblings.next : siblings.previous;
    if (to !== null) navigate(`/users/${to}`);
  }

  return (
    <div
      className="relative mx-auto flex max-w-4xl flex-col gap-8"
      onTouchStart={hasSiblings ? onTouchStart : undefined}
      onTouchEnd={hasSiblings ? onTouchEnd : undefined}
    >
      {/* Walking the list you came from. Hidden when this profile was not opened
          from browse or search, since then there is no list to walk. */}
      {hasSiblings && (
        <>
          <ProfileStep
            to={siblings.previous}
            label="Previous profile"
            className="left-0 xl:-left-16"
          />
          <ProfileStep to={siblings.next} label="Next profile" className="right-0 xl:-right-16" />
        </>
      )}
      {/* A fixed photo column rather than a fraction of the viewport. At a 2fr
          share of a wide screen the portrait grew to roughly 575px tall while the
          text beside it ran to barely 400, leaving an obvious void. Capping the
          column keeps the two sides in the same range at any window width. */}
      <div className="grid gap-8 md:grid-cols-[minmax(0,19rem)_1fr]">
        <PhotoGallery pictures={profile.pictures} name={profile.firstName} />

        <div className="flex flex-col gap-5">
          <header>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-medium text-ink">
                {profile.firstName} {profile.lastName}
                {profile.age !== null && <span className="text-stone">, {profile.age}</span>}
              </h1>

              {/* Presence as a word, not only a colour. */}
              <span
                className={[
                  'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                  isOnline ? 'bg-matcha-soft text-matcha-deep' : 'bg-paper text-stone',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${isOnline ? 'bg-matcha' : 'bg-stone/60'}`}
                />
                {isOnline ? 'Online now' : formatLastSeen(profile.lastSeen)}
              </span>
            </div>

            <p className="mt-1 text-sm text-stone">@{profile.username}</p>

            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone">
              {distance !== null && (
                <span className="flex items-center gap-1.5">
                  <MapPinIcon size={15} weight="fill" aria-hidden="true" />
                  {formatDistance(distance)}
                  {profile.locationName && ` · ${profile.locationName}`}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <StarIcon size={15} weight="fill" aria-hidden="true" />
                Fame <span className="font-mono tabular-nums">{Math.round(profile.fameRating)}</span>
              </span>
            </p>
          </header>

          {(theyLikeMe || connected) && (
            <p
              className={[
                'rounded-lg px-3 py-2 text-sm font-medium',
                connected ? 'bg-matcha-soft text-matcha-deep' : 'bg-rose-soft text-rose',
              ].join(' ')}
            >
              {connected
                ? `You and ${profile.firstName} liked each other. You can message now.`
                : `${profile.firstName} likes you.`}
            </p>
          )}

          {/* The subject requires profiles to show every available field except the
              email and password, and gender and orientation were both missing. */}
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 border-y border-line py-4 text-sm">
            <div>
              <dt className="text-stone">Gender</dt>
              <dd className="mt-0.5 font-medium text-ink">{describeGender(profile.gender)}</dd>
            </div>
            <div>
              <dt className="text-stone">Interested in</dt>
              <dd className="mt-0.5 font-medium text-ink">
                {describePreference(profile.sexualPreference)}
              </dd>
            </div>
          </dl>

          {profile.biography && (
            <p className="max-w-prose text-base leading-relaxed break-words whitespace-pre-line text-ink">
              {profile.biography}
            </p>
          )}

          {profile.tags.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium text-ink">
                Interests
                {shared.length > 0 && (
                  <span className="font-normal text-stone">
                    {' '}
                    · <span className="font-mono tabular-nums">{shared.length}</span> in common
                  </span>
                )}
              </span>
              <ul className="flex flex-wrap gap-2">
                {profile.tags.map((tag) => {
                  const isShared = myTags.has(tag);
                  return (
                    <li
                      key={tag}
                      className={[
                        'rounded-full px-3 py-1 text-sm',
                        isShared
                          ? 'bg-matcha text-white'
                          : 'border border-line text-stone',
                      ].join(' ')}
                    >
                      {tag}
                      {isShared && <span className="sr-only"> (you share this)</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            {!iHaveAvatar && !iLikeThem && (
              <p className="rounded-lg bg-paper px-3 py-2 text-sm text-stone">
                Add a profile picture before you can like anyone.{' '}
                <Link to="/profile/setup" className="text-matcha-deep underline underline-offset-4">
                  Add one now
                </Link>
              </p>
            )}

            {isBlocked && (
              <p className="rounded-lg bg-paper px-3 py-2 text-sm text-stone">
                You blocked {profile.firstName}. They stay out of your suggestions and searches, and
                neither of you can message the other until you unblock them.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {isBlocked ? null : connected ? (
                <>
                  <Link
                    to={`/chat/${profile.userId}`}
                    className="flex min-h-11 items-center gap-2 rounded-lg bg-matcha px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-matcha-deep active:scale-[0.97]"
                  >
                    <ChatCircleIcon size={18} weight="fill" aria-hidden="true" />
                    Message
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDialog('unlike')}
                    disabled={busy}
                    className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium text-stone transition-[transform,color] duration-150 hover:text-rose active:scale-[0.97] disabled:opacity-60"
                  >
                    <HeartBreakIcon size={18} aria-hidden="true" />
                    Unmatch
                  </button>
                </>
              ) : iLikeThem ? (
                <>
                  <span className="flex min-h-11 items-center gap-2 rounded-lg bg-rose-soft px-4 text-sm font-medium text-rose">
                    <HeartIcon size={18} weight="fill" aria-hidden="true" />
                    You liked {profile.firstName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDialog('unlike')}
                    disabled={busy}
                    className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-4 text-sm font-medium text-stone transition-[transform,color] duration-150 hover:text-rose active:scale-[0.97] disabled:opacity-60"
                  >
                    <HeartBreakIcon size={18} aria-hidden="true" />
                    Remove like
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    void run(
                      async () => {
                        // The response says whether this completed a match, which
                        // is exactly the state change - no re-fetch required.
                        const { isMatch } = await interactionsApi.likeUser(profile.userId);
                        setLikeSentThisVisit(true);
                        setProfile((current) =>
                          current ? { ...current, isConnected: isMatch } : current
                        );
                      },
                      theyLikeMe
                        ? `You and ${profile.firstName} are now matched. You can message each other.`
                        : `You liked ${profile.firstName}.`
                    )
                  }
                  disabled={busy || !iHaveAvatar}
                  className="flex min-h-11 items-center gap-2 rounded-lg bg-rose px-4 text-sm font-medium text-white transition-[transform,background-color] duration-150 hover:bg-rose/90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <HeartIcon size={18} weight="fill" aria-hidden="true" />
                  {theyLikeMe ? 'Like back' : 'Like'}
                </button>
              )}

              {/* Destructive actions sit apart from the primary one. */}
              <button
                type="button"
                onClick={() =>
                  isBlocked
                    ? void run(
                        async () => {
                          await interactionsApi.unblockUser(profile.userId);
                          setIsBlocked(false);
                        },
                        `${profile.firstName} is unblocked. They can appear in your suggestions again.`
                      )
                    : setDialog('block')
                }
                disabled={busy}
                className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 sm:ml-auto text-sm text-stone transition-[transform,color] duration-150 hover:text-ink active:scale-[0.97] disabled:opacity-60"
              >
                <ProhibitIcon size={17} aria-hidden="true" />
                {isBlocked ? 'Unblock' : 'Block'}
              </button>
              <button
                type="button"
                onClick={() => setDialog('report')}
                disabled={busy}
                className="flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm text-stone transition-[transform,color] duration-150 hover:text-ink active:scale-[0.97] disabled:opacity-60"
              >
                <WarningIcon size={17} aria-hidden="true" />
                Report
              </button>
            </div>

            {notice && (
              <p role="status" className="text-sm text-matcha-deep">
                {notice}
              </p>
            )}
            {actionError && (
              <p role="alert" className="rounded-lg bg-rose-soft px-3 py-2 text-sm text-rose">
                {actionError}
              </p>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === 'unlike'}
        title={connected ? `Unmatch ${profile.firstName}?` : `Remove your like?`}
        confirmLabel={connected ? 'Unmatch' : 'Remove like'}
        destructive
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          void run(async () => {
            await interactionsApi.unlikeUser(profile.userId);
            setLikeSentThisVisit(false);
            // Removing my like breaks the match by definition, so the connection
            // is gone whichever direction it was.
            setProfile((current) => (current ? { ...current, isConnected: false } : current));
          }, connected
            ? `You and ${profile.firstName} are no longer matched.`
            : `Your like has been removed.`)
        }
      >
        {connected
          ? 'Your conversation closes and neither of you can message the other. You can like them again later, but the messages will not come back.'
          : `${profile.firstName} stops getting notifications from you. Nothing tells them you had liked them.`}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'block'}
        title={`Block ${profile.firstName}?`}
        confirmLabel="Block"
        destructive
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          void run(async () => {
            await interactionsApi.blockUser(profile.userId);
            navigate('/browse', { replace: true });
          })
        }
      >
        They disappear from your suggestions, neither of you gets notifications from the other, and
        any likes between you are deleted - including a match, which cannot be restored by
        unblocking.
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === 'report'}
        title={`Report ${profile.firstName} as a fake account?`}
        confirmLabel="Send report"
        busy={busy}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          void run(async () => {
            await interactionsApi.reportUser(profile.userId, reportReason.trim() || undefined);
            if (blockWithReport) {
              await interactionsApi.blockUser(profile.userId);
              navigate('/browse', { replace: true });
            }
          }, blockWithReport ? undefined : 'Report sent. Thank you.')
        }
      >
        <label htmlFor="report-reason" className="mb-2 block">
          This goes to the moderators. Telling them what you noticed helps.
        </label>
        <label className="mb-3 flex items-center gap-2 text-sm text-ink">
          <input
            type="checkbox"
            checked={blockWithReport}
            onChange={(event) => setBlockWithReport(event.target.checked)}
            className="size-4 accent-rose"
          />
          Block {profile.firstName} as well
        </label>

        <textarea
          id="report-reason"
          value={reportReason}
          onChange={(event) => setReportReason(event.target.value)}
          rows={3}
          maxLength={500}
          placeholder="What made you think this account is fake? (optional)"
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-base text-ink"
        />
      </ConfirmDialog>
    </div>
  );
}
