import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import queryClient from "../services/queryClient";

const AuthContext = createContext(null);

// Convert phone number to synthetic Supabase email
const phoneToEmail = (phone) => {
  const digits = phone.replace("+", "").replace(/\s/g, "");
  return `${digits}@phone.klarify.app`;
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setUser(currentSession?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  // ── Email auth (unchanged) ────────────────────────────────────────────────
  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  };

  const signUp = async (email, password, fullName) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
      },
    });
    if (error) throw error;
    return data;
  };

  // ── Phone auth ────────────────────────────────────────────────────────────
  /**
   * Create a Supabase account for a phone user after OTP is verified.
   * Uses a synthetic email (+237XXX@phone.klarify.app) so Supabase
   * can store the user without needing native phone auth enabled.
   */
  const signUpWithPhone = async (phone, password, fullName) => {
    const email = phoneToEmail(phone);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          phone_number: phone,
          phone: phone,
          auth_method: "phone",
        },
      },
    });
    if (error) throw error;
    return data;
  };

  /**
   * Sign in an existing phone user with phone + password.
   */
  const signInWithPhone = async (phone, password) => {
    const email = phoneToEmail(phone);
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    try {
      // Attempt global sign-out first; fall back to local sign-out if offline or session expired
      const { error } = await supabase.auth.signOut();
      if (error) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      }
    } catch {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    } finally {
      // Always clear in-memory auth state, cached queries, and leftover session keys
      setUser(null);
      setSession(null);
      try {
        queryClient.clear();
      } catch {
        // Ignore queryClient errors
      }
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("sb-") && k.endsWith("-auth-token")) {
            localStorage.removeItem(k);
          }
        });
        [
          "flow_persona",
          "flow_track",
          "flow_subjects",
          "flow_interest",
          "flow_user_skills",
          "flow_user_preferences",
        ].forEach((k) => sessionStorage.removeItem(k));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const signInWithGoogle = async (redirectPath) => {
    return signInWithOAuthProvider("google", redirectPath);
  };

  const signInWithOAuthProvider = async (provider, redirectPath) => {
    const targetPath =
      redirectPath || sessionStorage.getItem("post_login_redirect") || "/flow";
    const safePath = targetPath.startsWith("/") ? targetPath : "/flow";
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}${safePath}`,
      },
    });
    if (error) throw error;
    return data;
  };

  const updateUserProfile = async (updates) => {
    const { data, error } = await supabase.auth.updateUser({
      data: updates,
    });
    if (error) throw error;
    if (data?.user) {
      setUser(data.user);
    }
    return data;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signIn,
        signUp,
        signUpWithPhone,
        signInWithPhone,
        signOut,
        signInWithGoogle,
        signInWithOAuthProvider,
        updateUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
