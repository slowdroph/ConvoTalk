import { useContext } from "react";
import { AuthContext } from "../contexts/AuthContext";

export function useCacheScope(): string {
    const auth = useContext(AuthContext);
    return auth?.user?._id ?? "anonymous";
}
