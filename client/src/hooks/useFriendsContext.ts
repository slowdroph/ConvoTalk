import { useContext } from "react";
import { FriendsContext } from "../contexts/FriendsContext";

export function useFriendsContext() {
    const context = useContext(FriendsContext);
    if (!context) {
        throw new Error(
            "useFriendsContext deve ser usado dentro de um FriendsProvider",
        );
    }
    return context;
}