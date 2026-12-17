import { createContext, useContext } from "react";

// The provider lives in AuthProvider.jsx: a file that exports only components keeps fast refresh working (L3)
export const AuthContext = createContext();

// useAuth() -> { currentUser, logout, refreshUser }
export const useAuth = () => useContext(AuthContext);
