// ─── firebase-config.js ───────────────────────────────
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth }        from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore }   from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey:            "AIzaSyBhgUxodPYKm9YdhXTK9B1OWk8l6WljeS8",
  authDomain:        "weekly-quest-ee4d2.firebaseapp.com",
  projectId:         "weekly-quest-ee4d2",
  storageBucket:     "weekly-quest-ee4d2.firebasestorage.app",
  messagingSenderId: "188472772495",
  appId:             "1:188472772495:web:fe22ffc8f77c82793b2dfa",
  measurementId:     "G-ELCGK8HRG4"
};

const app  = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db   = getFirestore(app);