/**
 * Types for everything the backend sends and receives.
 *
 * The backend is not internally consistent about casing or number types:
 *   - /api/profiles/*  returns camelCase, and parses NUMERIC columns into real numbers.
 *   - /api/browsing/*  returns snake_case, and passes NUMERIC columns straight through,
 *                      so fame_rating / latitude / longitude arrive as strings ("45.00").
 *   - /api/chat/*      mixes both: conversations are camelCase, messages are snake_case.
 *
 * Rather than leak that into every component, this file declares two layers:
 *   - `Wire*` types  - exactly what arrives on the network, warts and all.
 *   - plain types    - the normalised shape the app actually uses: camelCase, real
 *                      numbers, ISO date strings.
 *
 * The mapping between them lives in the matching src/api/*.api.ts module, so the
 * ugliness is confined to one place per endpoint.
 */

/* ------------------------------------------------------------------ *
 * Shared
 * ------------------------------------------------------------------ */

/** Almost every mutating endpoint answers with this. */
export interface MessageResponse {
  message: string;
}

/** Backend stores these as free text; these are the values it actually produces. */
export type Gender = 'male' | 'female' | 'other';
export type SexualPreference = 'male' | 'female' | 'bisexual';

/**
 * The five notification types createNotification() is ever called with - one per
 * event the subject requires. 'message' is raised by the WebSocket gateway when a
 * direct message is delivered, the other four by the interactions service.
 */
export type NotificationType = 'like' | 'match' | 'unlike' | 'view' | 'message';

/* ------------------------------------------------------------------ *
 * Auth
 * ------------------------------------------------------------------ */

export interface AuthUser {
  id: number;
  username: string;
  email: string;
}

export interface LoginPayload {
  /** The backend matches this against username OR email. */
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

export interface RegisterPayload {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  password: string;
}

export interface RegisterResponse {
  message: string;
  user: { id: number; email: string; username: string };
}

export interface ConfirmPasswordResetPayload {
  token: string;
  newPassword: string;
}

/* ------------------------------------------------------------------ *
 * Profiles
 * ------------------------------------------------------------------ */

export interface Picture {
  id: number;
  url: string;
  isProfilePicture: boolean;
}

/**
 * Returned by GET /api/profiles/me and GET /api/profiles/:userId.
 * Already camelCase and number-parsed by the backend, so wire == app here.
 *
 * One deliberate difference from the backend's own `shared/types.ts`: it declares
 * `lastSeen` as `Date`, but JSON.stringify turns a Date into an ISO string, so
 * what actually arrives is a string. Typing it as Date would compile and then
 * crash on `.getTime()`.
 */
export interface Profile {
  userId: number;
  username: string;
  /** Only present on your own profile - the server withholds other people's. */
  email?: string;
  firstName: string;
  lastName: string;
  gender: Gender | null;
  sexualPreference: SexualPreference | null;
  biography: string | null;
  /** YYYY-MM-DD, or null when the user hasn't set it yet. */
  birthdate: string | null;
  /** Computed server-side from birthdate. Null when birthdate is unset. */
  age: number | null;
  fameRating: number;
  /**
   * Only on your own profile. False for an account created with 42, which signs in
   * through 42 and has no Matcha password. Absent until the backend sends it.
   */
  hasPassword?: boolean;
  /** Only on your own profile. Other people's coordinates are never sent. */
  latitude?: number | null;
  longitude?: number | null;
  /** Kilometres from you, computed server-side. Only on someone else's profile. */
  distance?: number | null;
  /** Human-readable place name, e.g. "Bangkok, Thailand". */
  locationName: string | null;
  isCustomLocation: boolean;
  isOnline: boolean;
  /** ISO 8601, or null if never set. */
  lastSeen: string | null;
  tags: string[];
  pictures: Picture[];
  /** Only present when viewing someone else's profile. True = they liked you. */
  hasLikedViewer?: boolean;
  /** Only present when viewing someone else's profile. True = you liked them. */
  hasLikedTarget?: boolean;
  /** Only present when viewing someone else's profile. True = mutual match. */
  isConnected?: boolean;
}

/**
 * Your own profile.
 *
 * Same shape, except the server includes the three things it withholds from
 * everyone else. Separating the two stops the compiler accepting
 * `someoneElse.email`, which is exactly the leak that was just closed.
 */
export interface OwnProfile extends Profile {
  email: string;
  latitude: number | null;
  longitude: number | null;
}

export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  /** Changing this sends a new verification email and logs the user out until they confirm. */
  email?: string;
  gender?: Gender;
  sexualPreference?: SexualPreference;
  biography?: string;
  /** YYYY-MM-DD. Rejected with 400 if it makes the user under 18. */
  birthdate?: string;
  latitude?: number;
  longitude?: number;
  locationName?: string;
  isCustomLocation?: boolean;
  tags?: string[];
}

export interface UpdateProfileResponse {
  message: string;
  profile: Profile;
}

export interface AddPictureResponse {
  message: string;
  picture: Picture;
}

/** Rows from GET /api/profiles/me/views and /me/likes. */
export interface InteractionUserSummary {
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  /** ISO 8601. When the view or like happened. */
  timestamp: string;
}

/** Row from GET /api/tags. */
export interface Tag {
  id: number;
  name: string;
}

/* ------------------------------------------------------------------ *
 * Browsing & search
 * ------------------------------------------------------------------ */

/** Raw row from /api/browsing/candidates and /search - snake_case, unparsed numerics. */
export interface WireBrowsingCandidate {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  is_online: boolean;
  gender: string;
  sexual_preference: string;
  biography: string;
  /** NUMERIC column, arrives as a string like "45.00". */
  fame_rating: string | number;
  birthdate: string | null;
  /** Cast to ::int server-side. Null when the user has no birthdate set. */
  age: number | null;
  avatar_url: string | null;
  tags: string[];
  common_tags_count: number;
  /** Computed in JS server-side, so always a real number. */
  distance: number;
  /** NUMERIC columns, so strings, and absent until the backend ships them. */
  latitude?: string | number | null;
  longitude?: string | number | null;
  matchScore?: number;
}

/** Normalised candidate the app works with. */
export interface BrowsingCandidate {
  id: number;
  username: string;
  firstName: string;
  lastName: string;
  isOnline: boolean;
  gender: Gender | null;
  sexualPreference: SexualPreference | null;
  biography: string;
  fameRating: number;
  birthdate: string | null;
  /** Null when the user has no birthdate set - display a fallback, don't assume a number. */
  age: number | null;
  avatarUrl: string | null;
  tags: string[];
  commonTagsCount: number;
  /** Kilometres from the current user. */
  distance: number;
  /** Null when the backend sent no position, which the map skips rather than guesses. */
  latitude: number | null;
  longitude: number | null;
  /** Server-computed relevance: 45% distance, 35% shared tags, 20% fame. */
  matchScore?: number;
}

export type CandidateSortBy = 'age' | 'distance' | 'fame' | 'commonTags';
export type SortOrder = 'asc' | 'desc';

export interface BrowsingFilters {
  minAge?: number;
  maxAge?: number;
  minFame?: number;
  maxFame?: number;
  /** Kilometres. Backend defaults to 1000 when omitted. */
  maxDistance?: number;
  /** Search only - ignored by /candidates. */
  tags?: string[];
  sortBy?: CandidateSortBy;
  order?: SortOrder;
  /** Backend defaults to 20 per page from offset 0. */
  limit?: number;
  offset?: number;
}

/** Both browsing endpoints answer with this envelope rather than a bare array. */
export interface WirePage<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

/* ------------------------------------------------------------------ *
 * Interactions
 * ------------------------------------------------------------------ */

export interface LikeResponse {
  /** True when the like was reciprocal and the two are now connected. */
  isMatch: boolean;
}

export interface ReportResponse {
  id: number;
}

/* ------------------------------------------------------------------ *
 * Chat
 * ------------------------------------------------------------------ */

/** Raw message row - snake_case. Note `is_read` is absent on WebSocket frames. */
export interface WireMessage {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read?: boolean;
  created_at: string;
}

export interface Message {
  id: number;
  senderId: number;
  receiverId: number;
  content: string;
  isRead: boolean;
  /** ISO 8601. */
  createdAt: string;
}

/** Already camelCase from the backend. */
export interface ConversationSummary {
  matchUserId: number;
  matchUsername: string;
  matchFirstName: string;
  matchLastName: string;
  avatarUrl: string | null;
  lastMessage: string | null;
  /** ISO 8601, or null when no message has been exchanged yet. */
  lastMessageCreatedAt: string | null;
  unreadCount: number;
}

/* ------------------------------------------------------------------ *
 * Notifications
 * ------------------------------------------------------------------ */

/** Raw notification row - snake_case. */
export interface WireNotification {
  id: number;
  user_id: number;
  sender_id: number;
  type: NotificationType;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface Notification {
  id: number;
  userId: number;
  senderId: number;
  type: NotificationType;
  message: string;
  isRead: boolean;
  /** ISO 8601. */
  createdAt: string;
}

/* ------------------------------------------------------------------ *
 * WebSocket frames
 * ------------------------------------------------------------------ */

/** The only frame the client is allowed to send. */
export interface ChatMessageFrame {
  type: 'chat_message';
  recipientId: number;
  content: string;
}

export type ClientFrame = ChatMessageFrame;

/**
 * Frames the server sends. The naming is inconsistent - `chat_message` and
 * `user_status` are snake_case, the notification frame is colon-style - but that
 * is what the gateway emits, so it is matched exactly.
 */
export type ServerFrame =
  | { type: 'chat_message'; message: WireMessage }
  | { type: 'notification:received'; notification: WireNotification }
  | { type: 'user_status'; userId: number; isOnline: boolean }
  | {
      type: 'error';
      message: string;
      /** Present when the refusal is the chat rate limit, absent otherwise. */
      code?: 'rate_limited';
      /** How long to wait before sending again, in milliseconds. */
      retryAfterMs?: number;
    };
