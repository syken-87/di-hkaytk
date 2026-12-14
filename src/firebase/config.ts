import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import { getDatabase, type Database } from 'firebase/database';

const firebaseConfig = {
  apiKey: 'AIzaSyC_5ENICR5XnOO2KA6T7G-xrLEjH8sG_R0',
  authDomain: 'project-428036553452675383.firebaseapp.com',
  databaseURL: 'https://project-428036553452675383-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'project-428036553452675383',
  storageBucket: 'project-428036553452675383.firebasestorage.app',
  messagingSenderId: '834155144531',
  appId: '1:834155144531:web:e98c5546ac84e24d222da6',
  measurementId: 'G-59VS6MQ3CS',
};

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const db: Database = getDatabase(app);

let analyticsInstance: Analytics | null = null;
if (typeof window !== 'undefined') {
  isAnalyticsSupported()
    .then((supported) => {
      if (supported) {
        analyticsInstance = getAnalytics(app);
      }
    })
    .catch(() => {
      analyticsInstance = null;
    });
}

export function getFirebaseAnalytics(): Analytics | null {
  return analyticsInstance;
}
