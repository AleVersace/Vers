// Which email Vers may trust for a connected sheet app's user. The app's own
// Auth service answers who a token belongs to (its /auth/v1/user response);
// this decides whether that answer proves the person owns the address.
//
// Vers accounts are Google accounts with a verified email, so the strongest
// proof is the same: a Google identity with that verified email. An address
// confirmed by email also counts, but only when the app requires confirmation
// before sign-in; an app that confirms automatically would let anyone claim
// any address.

export interface SheetAuthUser {
  email?: unknown;
  email_confirmed_at?: unknown;
  is_anonymous?: unknown;
  identities?: unknown;
}

export interface SheetAuthSettings {
  mailer_autoconfirm?: unknown;
}

const normalizedEmail = (value: unknown) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const accountEmail = (user: SheetAuthUser | null | undefined) => {
  if (!user || user.is_anonymous === true) return "";
  const email = normalizedEmail(user.email);
  return /^[^\s@]+@[^\s@]+$/.test(email) ? email : "";
};

/** The account's email when a Google identity has verified it, else null. */
export function googleVerifiedSheetEmail(
  user: SheetAuthUser | null | undefined,
): string | null {
  const email = accountEmail(user);
  if (!email || !Array.isArray(user?.identities)) return null;
  const verified = user.identities.some((identity: unknown) => {
    if (!identity || typeof identity !== "object") return false;
    const { provider, identity_data: data } = identity as {
      provider?: unknown;
      identity_data?: { email?: unknown; email_verified?: unknown } | null;
    };
    return (
      provider === "google" &&
      normalizedEmail(data?.email) === email &&
      data?.email_verified === true
    );
  });
  return verified ? email : null;
}

/** The email Vers may trust, or null when the account does not prove it. */
export function verifiedSheetEmail(
  user: SheetAuthUser | null | undefined,
  settings: SheetAuthSettings | null | undefined,
): string | null {
  const google = googleVerifiedSheetEmail(user);
  if (google) return google;
  const email = accountEmail(user);
  const confirmed =
    typeof user?.email_confirmed_at === "string" &&
    user.email_confirmed_at.trim() !== "";
  return email && confirmed && settings?.mailer_autoconfirm === false
    ? email
    : null;
}
