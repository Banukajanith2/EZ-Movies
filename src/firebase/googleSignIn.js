import { GoogleAuthProvider, browserPopupRedirectResolver, signInWithPopup } from "firebase/auth";
import { auth } from "./config";

/*
 * Google popup sign-in, used by the Login page only (A1).
 * Firebase needs Google's iframe scripts (~410 kB) for the popup. getAuth() loads them on every page
 * for phones and Safari and holds up the login state meanwhile, so config.js leaves them out.
 */
const googleProvider = new GoogleAuthProvider();

// Firebase creates its own instance of the resolver class it's given. This one always hands out the
// same instance, so what preloadGoogleSignIn() loaded is what signInWithPopup() uses.
let shared = null;
class SharedPopupResolver extends browserPopupRedirectResolver {
  constructor() {
    if (shared) return shared;
    super();
    shared = this;
  }
}

/**
 * Call when the Login page opens: Safari blocks a popup that opens too long after the click, so the
 * scripts must be ready by then. `_initialize` is a Firebase internal; if it ever goes away or fails,
 * signInWithPopup() still loads the scripts itself on click.
 */
export const preloadGoogleSignIn = () => {
  new SharedPopupResolver()._initialize?.(auth)?.catch(() => {});
};

export const signInWithGoogle = () => signInWithPopup(auth, googleProvider, SharedPopupResolver);
