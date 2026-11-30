import { createContext, useContext, useEffect, useState } from 'react'
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth'
import { doc, getDocs, collection, serverTimestamp, runTransaction } from 'firebase/firestore'
import { auth, db, googleProvider } from '../services/firebase'
import { seedUserData } from '../services/seedService'

const AuthContext = createContext(null)

// Evita rodar a preparação do usuário duas vezes em paralelo na mesma aba
// (ex.: StrictMode ou eventos de auth repetidos), o que duplicava os baralhos de exemplo.
const userSetupInflight = new Map()

async function setupUser(firebaseUser) {
  const userRef = doc(db, 'users', firebaseUser.uid)
  // Transação: só quem efetivamente cria o documento do usuário roda o seed inicial.
  const created = await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef)
    if (snap.exists()) return false
    tx.set(userRef, {
      email: firebaseUser.email,
      name: firebaseUser.displayName || firebaseUser.email,
      photoURL: firebaseUser.photoURL || null,
      streak: 0,
      lastStudyDate: null,
      dailyGoal: 20,
      createdAt: serverTimestamp(),
    })
    return true
  })

  if (created) {
    await seedUserData(firebaseUser.uid)
  } else {
    // Roda o seed se o usuário não tiver nenhum baralho
    const decksSnap = await getDocs(collection(db, 'users', firebaseUser.uid, 'decks'))
    if (decksSnap.empty) {
      await seedUserData(firebaseUser.uid)
    }
  }
}

function setupUserOnce(firebaseUser) {
  const uid = firebaseUser.uid
  if (!userSetupInflight.has(uid)) {
    userSetupInflight.set(uid, setupUser(firebaseUser).finally(() => userSetupInflight.delete(uid)))
  }
  return userSetupInflight.get(uid)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        await setupUserOnce(firebaseUser)
        setUser(firebaseUser)
      } else {
        setUser(null)
      }
      setLoading(false)
    })
    return unsubscribe
  }, [])

  const signInWithGoogle = () => signInWithPopup(auth, googleProvider)

  const signInWithEmail = (email, password) =>
    signInWithEmailAndPassword(auth, email, password)

  const signUpWithEmail = (email, password) =>
    createUserWithEmailAndPassword(auth, email, password)

  const signOut = () => firebaseSignOut(auth)

  return (
    <AuthContext.Provider
      value={{ user, loading, signInWithGoogle, signInWithEmail, signUpWithEmail, signOut }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
