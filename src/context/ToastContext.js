import { createContext, useContext } from "react";

// The provider lives in ToastProvider.jsx (L3)
export const ToastContext = createContext();

// useToast() -> { showToast(message, type = "success" | "error") }
export const useToast = () => useContext(ToastContext);
