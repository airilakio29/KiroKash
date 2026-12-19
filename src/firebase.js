import {
  app,
  auth,
  googleProvider,
  microsoftProvider,
  firebaseConfig,
  missingFirebaseKeys,
  isFirebaseConfigured,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  linkWithCredential,
  fetchSignInMethodsForEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset
} from './firebaseAuth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  increment,
  writeBatch,
  Timestamp,
  arrayUnion
} from 'firebase/firestore';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL
} from 'firebase/storage';
import {
  getDatabase,
  ref as rtdbRef,
  set as rtdbSet,
  update as rtdbUpdate,
  onValue as rtdbOnValue,
  onDisconnect as rtdbOnDisconnect,
  serverTimestamp as rtdbServerTimestamp
} from 'firebase/database';

export let db = null;
export let storage = null;
export let rtdb = null;

if (isFirebaseConfigured && app) {
  db = getFirestore(app);
  try {
    storage = getStorage(app);
  } catch {
    storage = null;
  }
  try {
    if (firebaseConfig.databaseURL || firebaseConfig.projectId) {
      rtdb = getDatabase(app);
    }
  } catch {
    rtdb = null;
  }
}

export {
  auth,
  googleProvider,
  microsoftProvider,
  missingFirebaseKeys,
  isFirebaseConfigured,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  linkWithCredential,
  fetchSignInMethodsForEmail,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  increment,
  writeBatch,
  Timestamp,
  arrayUnion,
  storageRef,
  uploadBytes,
  getDownloadURL,
  rtdbRef,
  rtdbSet,
  rtdbUpdate,
  rtdbOnValue,
  rtdbOnDisconnect,
  rtdbServerTimestamp
};

export default app;
