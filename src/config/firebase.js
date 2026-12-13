// src/config/firebase.js
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

// REEMPLAZA ESTO CON TUS DATOS EXACTOS DE FIREBASE
const firebaseConfig = {
  apiKey: "AIzaSyDRaOg9vI9dLBIeHT1LthQmoSWWwaNaFek",
  authDomain: "igc-integra-cmms.firebaseapp.com",
  databaseURL: "https://igc-integra-cmms-default-rtdb.firebaseio.com",
  projectId: "igc-integra-cmms",
  storageBucket: "igc-integra-cmms.firebasestorage.app",
  messagingSenderId: "288051954976",
  appId: "1:288051954976:web:0412d0adc270a9fdcfc345"
};

// Inicialización de servicios backend
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

export { auth, db, storage };