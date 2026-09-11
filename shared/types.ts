export interface User {
  id: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  isVerified: boolean;
}

export interface RegisterPayload {
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  password: string;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface UserWithoutPassword {
  id: number;
  username: string;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: UserWithoutPassword;
}

export interface UserProfileData {
  userId: number;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  gender: string | null;
  sexualPreference: string | null;
  biography: string | null;
  birthdate: string | null;
  age: number | null;
  fameRating: number;
  latitude: number | null;
  longitude: number | null;
  locationName: string | null;
  isCustomLocation: boolean;
  isOnline: boolean;
  lastSeen: string | null;
  tags: string[];
  pictures: Array<{ id: number; url: string; isProfilePicture: boolean }>;
  hasLikedViewer?: boolean;
  isConnected?: boolean;
}

export interface BrowsingCandidate {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  is_online: boolean;
  gender: string;
  sexual_preference: string;
  biography: string;
  fame_rating: number;
  latitude: number;
  longitude: number;
  birthdate: string | null;
  age: number | null;
  avatar_url: string | null;
  tags: string[];
  common_tags_count: number;
  distance: number;
}

export interface InteractionUserSummary {
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  timestamp: string;
}

export interface ConversationSummary {
  matchUserId: number;
  matchUsername: string;
  matchFirstName: string;
  matchLastName: string;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastMessageCreatedAt: string | null;
  unreadCount: number;
}

export interface MessageRow {
  id: number;
  sender_id: number;
  receiver_id: number;
  content: string;
  is_read?: boolean;
  created_at: string;
}

export interface NotificationRow {
  id: number;
  user_id: number;
  type: string;
  sender_id: number;
  message: string;
  is_read: boolean;
  created_at: string;
}
