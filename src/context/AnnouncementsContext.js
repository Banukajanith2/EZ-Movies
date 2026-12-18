import { createContext, useContext } from "react";

export const AnnouncementsContext = createContext(null);

/** -> { enabled, items: [{ id, title, message, link, level, createdAt: Date, expiresAt: Date|null, unread }], unreadCount, markRead(ids), markAllRead() } */
export const useAnnouncements = () => useContext(AnnouncementsContext);
