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

export {};
