/**
 * Admin accounts (F17). Admins see the /admin page and can send announcements to every
 * signed-in user's bell. This list only controls the UI: the real check is isAdmin() in
 * firestore.rules, which must list the SAME uids (Firebase console > Authentication > User UID).
 * A uid is not a secret, so it is fine in the public bundle.
 */
export const ADMIN_UIDS = ["ulaO1JVj6sNifgFT6VWVbOtFyeu2"];

export const isAdmin = (user) => !!user && ADMIN_UIDS.includes(user.uid);
