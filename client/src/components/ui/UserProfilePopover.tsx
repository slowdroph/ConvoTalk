import { useState, useRef, useEffect } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import Avatar from "./Avatar";
import CountryFlag from "./CountryFlag";
import { countryName } from "../../i18n/catalogs";
import { formatLastSeen } from "../../utils/formatLastSeen";
import api from "../../services/api";
import { focusRingClasses } from "./buttonStyles";

interface UserProfilePopoverProps {
    children: ReactNode;
    userId?: string;
    name?: string;
    avatar?: string;
    publicId?: string;
    status?: string;
    isOnline?: boolean;
    lastSeen?: string | null;
}

export default function UserProfilePopover({
    children,
    userId,
    name,
    avatar,
    publicId,
    status,
    isOnline,
    lastSeen,
}: UserProfilePopoverProps) {
    const { t } = useTranslation("profile");
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState<"left" | "right">("right");
    const [country, setCountry] = useState<string>("");
    const countryFetchedRef = useRef(false);
    const [isTouch] = useState<boolean>(
        () =>
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(hover: none)").matches,
    );
    const wrapRef = useRef<HTMLDivElement>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    useEffect(() => {
        if (!open || !isTouch) return;
        const handleClickOutside = (e: PointerEvent) => {
            if (
                wrapRef.current &&
                !wrapRef.current.contains(e.target as Node)
            ) {
                setOpen(false);
            }
        };
        document.addEventListener("pointerdown", handleClickOutside);
        return () => {
            document.removeEventListener("pointerdown", handleClickOutside);
        };
    }, [open, isTouch]);

    useEffect(() => {
        if (!open || countryFetchedRef.current || !userId) return;
        countryFetchedRef.current = true;
        api.get(`/user/${userId}/status`)
            .then(({ data }) => setCountry(data.country || ""))
            .catch(() => {
                countryFetchedRef.current = false;
            });
    }, [open, userId]);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const calculatePosition = () => {
        if (!wrapRef.current) return;
        const rect = wrapRef.current.getBoundingClientRect();
        const popoverWidth = 224; // w-56 = 14rem
        if (rect.left + popoverWidth > window.innerWidth - 16) {
            setPosition("left");
        } else {
            setPosition("right");
        }
    };

    const openAfterDelay = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            calculatePosition();
            setOpen(true);
        }, 350);
    };

    const toggleOpen = () => {
        calculatePosition();
        setOpen((v) => !v);
    };

    const closeAfterDelay = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setOpen(false), 120);
    };

    if (!userId || !name) {
        return <>{children}</>;
    }

    return (
        <div
            ref={wrapRef}
            className="relative inline-flex gap-2.5"
            onMouseEnter={isTouch ? undefined : openAfterDelay}
            onMouseLeave={isTouch ? undefined : closeAfterDelay}
            onClick={() => {
                if (isTouch) toggleOpen();
            }}
        >
            {children}
            {open && (
                <div
                    className={`absolute z-50 ${position === "right" ? "left-0" : "right-0"}`}
                    onMouseEnter={() => {
                        if (timerRef.current) clearTimeout(timerRef.current);
                        setOpen(true);
                    }}
                    onMouseLeave={closeAfterDelay}
                >
                    <div className="mt-1 ml-1 w-56 max-w-[calc(100vw-2rem)] bg-surface-container-high border border-outline-variant rounded-xl shadow-2xl p-4">
                        <div className="flex items-center gap-3 mb-3">
                            <Avatar src={avatar} name={name} size="md" />
                            <div className="min-w-0">
                                <p className="text-on-surface font-semibold text-sm truncate">
                                    {name}
                                </p>
                                {publicId && (
                                    <p className="text-on-surface-variant text-xs truncate font-mono">
                                        #{publicId}
                                    </p>
                                )}
                                {countryName(country) && (
                                    <p className="text-on-surface-variant text-xs truncate flex items-center gap-1.5 mt-0.5">
                                        <CountryFlag
                                            country={country}
                                            name={countryName(country)}
                                            className="w-4 h-3"
                                        />
                                        {countryName(country)}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="space-y-1 text-xs">
                            <p
                                className={
                                    isOnline
                                        ? "text-primary"
                                        : "text-on-surface-variant"
                                }
                            >
                                {isOnline
                                    ? t("popover.online")
                                    : lastSeen
                                      ? formatLastSeen(lastSeen)
                                      : t("popover.offline")}
                            </p>
                            {status && (
                                <p className="text-on-surface-variant truncate">
                                    {status}
                                </p>
                            )}
                        </div>

                        <Link
                            to={`/profile/${userId}`}
                            onClick={() => setOpen(false)}
                            className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-surface-container-high hover:text-primary ${focusRingClasses}`}
                        >
                            {t("popover.viewFullProfile")}
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
