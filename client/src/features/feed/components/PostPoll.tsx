import { useTranslation } from "react-i18next";
import type { PostPollPayload } from "../../../types";

interface PostPollProps {
    poll: PostPollPayload;
    voting?: boolean;
    onVote: (optionId: string | null) => void;
}

export default function PostPoll({
    poll,
    voting = false,
    onVote,
}: PostPollProps) {
    const { t } = useTranslation("feed");
    return (
        <div className="mt-3 space-y-2" aria-label={t("poll.aria")}>
            {poll.options.map((option) => {
                const selected = poll.myVoteOptionId === option._id;
                const percent =
                    poll.totalVotes > 0
                        ? Math.round((option.voteCount / poll.totalVotes) * 100)
                        : 0;

                return (
                    <button
                        key={option._id}
                        type="button"
                        onClick={() => onVote(selected ? null : option._id)}
                        disabled={voting}
                        aria-pressed={selected}
                        aria-label={
                            selected
                                ? t("poll.removeVote", { option: option.text })
                                : t("poll.vote", { option: option.text })
                        }
                        className={`relative min-h-11 w-full overflow-hidden rounded-xl border text-left transition-colors disabled:cursor-not-allowed disabled:opacity-70 ${
                            selected
                                ? "border-primary-border "
                                : "border-outline-variant hover:border-primary-border  "
                        }`}
                    >
                        <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 ${
                                selected
                                    ? "bg-primary-soft"
                                    : "bg-surface-container-highest "
                            }`}
                            style={{ width: `${percent}%` }}
                        />
                        <span className="relative flex items-center justify-between gap-2 px-3 py-2 text-sm">
                            <span className="flex min-w-0 items-center gap-1.5">
                                {selected && (
                                    <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        className="h-4 w-4 shrink-0 text-primary "
                                        fill="none"
                                        viewBox="0 0 24 24"
                                        stroke="currentColor"
                                        aria-hidden="true"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            strokeWidth={2}
                                            d="M5 13l4 4L19 7"
                                        />
                                    </svg>
                                )}
                                <span className="truncate text-on-surface ">
                                    {option.text}
                                </span>
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-on-surface-variant ">
                                {percent}%
                            </span>
                        </span>
                    </button>
                );
            })}

            <p className="text-xs text-on-surface-variant ">
                {poll.totalVotes === 1
                    ? t("poll.voteCount_one", { count: poll.totalVotes })
                    : t("poll.voteCount_other", { count: poll.totalVotes })}
                {poll.myVoteOptionId
                    ? t("poll.hintRemove")
                    : t("poll.hintVote")}
            </p>
        </div>
    );
}
