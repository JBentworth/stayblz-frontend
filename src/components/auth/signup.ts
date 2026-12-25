import type { User } from "../../types";

/** `POST /api/auth/signup`: either a verification email, or an immediate signed-in session. */
export type SignupAnswer = {
  requiresVerification?: boolean;
  message?: string;
  user?: User;
  token?: string | null;
};

/** Country and racing role are collected on `/welcome` after the account exists. */
export const signupProfileComplete = (user: User) => !!user.profile?.country && !!user.profile?.racingRole;

/**
 * Immediate session: the API set cookies and returned the new user.
 * `requiresVerification: true` stays the inbox path, including duplicate-email replies.
 */
export function immediateSignupUser(answer: SignupAnswer): User | null {
  if (answer.requiresVerification !== false) return null;
  const user = answer.user;
  return user?.id ? user : null;
}

/**
 * After an immediate signup, open the page they asked for, otherwise Finish your profile
 * for a new account, otherwise the dashboard. `/welcome` is stored as the sign-in return
 * path so the signed-in `/signup` redirect opens it instead of the dashboard.
 */
export function signupLanding(destination: string, user: User): string {
  if (destination && destination !== "/dashboard") return destination;
  return signupProfileComplete(user) ? "/dashboard" : "/welcome";
}
