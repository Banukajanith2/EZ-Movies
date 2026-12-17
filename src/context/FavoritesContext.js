import { createContext, useContext } from "react";

// The provider lives in FavoritesProvider.jsx (L3)
export const FavoritesContext = createContext(null);

// useFavorites() -> { ready, movieIds: Set<number>, tvIds: Set<number>, isFavorite(type, id) }
export const useFavorites = () => useContext(FavoritesContext);
