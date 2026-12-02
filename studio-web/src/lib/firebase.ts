import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

export function getFirebaseClient() {
  if (!isFirebaseConfigured()) {
    return { app: null, auth: null, db: null };
  }
  if (!app) {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
  return { app, auth, db };
}

export async function signInWithGoogle() {
  const { auth: a } = getFirebaseClient();
  if (!a) throw new Error("Firebase Google Login is not configured yet.");
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const res = await signInWithPopup(a, provider);
  const allowedEmail = (process.env.NEXT_PUBLIC_ALLOWED_EMAIL || "").trim().toLowerCase();
  if (allowedEmail && res.user.email?.toLowerCase() !== allowedEmail) {
    await signOut(a);
    throw new Error(`Access is restricted to ${allowedEmail}.`);
  }
  return res.user;
}

export async function signOutUser() {
  const { auth: a } = getFirebaseClient();
  if (a) await signOut(a);
}
