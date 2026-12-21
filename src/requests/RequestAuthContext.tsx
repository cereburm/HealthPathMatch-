import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { UserProfile } from './types';
import {
  checkIsAdmin,
  ensureAdminDocForBootstrapped,
  getUserProfile,
  saveOwnUserProfile,
} from './requestService';

interface RequestAuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (input: { displayName: string; unitName: string; title?: string }) => Promise<void>;
  refreshAuthState: () => Promise<void>;
}

const RequestAuthContext = createContext<RequestAuthContextValue | null>(null);

export const RequestAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const loadUserMeta = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setProfile(null);
      setIsAdmin(false);
      return;
    }

    try {
      await ensureAdminDocForBootstrapped(currentUser);
      const [adminFlag, existingProfile] = await Promise.all([
        checkIsAdmin(currentUser),
        getUserProfile(currentUser.uid),
      ]);
      setIsAdmin(adminFlag);
      setProfile(existingProfile);
      setAuthError(null);
    } catch (err) {
      console.error('Kullanıcı profili yüklenirken hata:', err);
      setAuthError('Kullanıcı profili yüklenirken bir bağlantı sorunu oluştu.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      await loadUserMeta(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserMeta]);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Giriş yapılamadı.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Google ile giriş başarısız oldu. Lütfen tekrar deneyin.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  const saveProfile = async (input: { displayName: string; unitName: string; title?: string }) => {
    if (!user) throw new Error('Oturum açık değil.');
    const updated = await saveOwnUserProfile(user, input, profile, isAdmin);
    setProfile(updated);
  };

  const refreshAuthState = async () => {
    await loadUserMeta(user);
  };

  return (
    <RequestAuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        authReady,
        authError,
        signingIn,
        signInWithGoogle,
        signOut,
        saveProfile,
        refreshAuthState,
      }}
    >
      {children}
    </RequestAuthContext.Provider>
  );
};

export function useRequestAuth(): RequestAuthContextValue {
  const ctx = useContext(RequestAuthContext);
  if (!ctx) {
    throw new Error('useRequestAuth must be used inside RequestAuthProvider');
  }
  return ctx;
}
