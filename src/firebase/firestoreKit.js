// Only ever loaded through loadFirestore() (./firestore.js). Lists exactly the Firestore
// functions the app uses, so the bundler can still drop the rest of the SDK.
import {
  getFirestore, doc, collection, getDoc, getDocs, getDocsFromServer, setDoc, updateDoc,
  addDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove, serverTimestamp, query, orderBy, limit,
  where, getCountFromServer,
} from "firebase/firestore";
import { app } from "./config";

export const db = getFirestore(app);

export const fs = {
  doc, collection, getDoc, getDocs, getDocsFromServer, setDoc, updateDoc,
  addDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove, serverTimestamp, query, orderBy, limit,
  where, getCountFromServer,
};
