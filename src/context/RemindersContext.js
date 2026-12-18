import { createContext, useContext } from "react";

// The provider lives in RemindersProvider.jsx (L3 pattern)
export const RemindersContext = createContext(null);

/**
 * useReminders() -> {
 *   enabled, ready, isFollowing(type, id), follow(item), unfollow(type, id),
 *   following: [{ ...reminder, status }], updates: [...], unreadCount, markRead(update), markAllRead()
 * }
 */
export const useReminders = () => useContext(RemindersContext);
