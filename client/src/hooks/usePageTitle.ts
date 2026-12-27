import { useEffect } from "react";
import { setPageTitle } from "../lib/pageTitle";

export function usePageTitle(title?: string | null) {
    useEffect(() => {
        setPageTitle(title);
        return () => setPageTitle(null);
    }, [title]);
}
