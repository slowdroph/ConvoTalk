import { z } from "zod";
import { MAX_INTERESTS, isInterestId } from "../../../shared/interests";
import {
    MAX_AGE,
    MAX_LANGUAGES,
    MIN_AGE,
    calculateAge,
    isGenderId,
    isLanguageId,
    isLanguageLevelId,
} from "../../../shared/profile";
import { SUPPORTED_LANGUAGES } from "../../../shared/i18n";

export const MAX_DISCOVER_FILTER_VALUES = 5;
const MAX_GROUP_INTERESTS = 5;

function csvFilterSchema(
    isValid: (value: string) => boolean,
    invalidMessage: string,
) {
    return z.preprocess(
        (value) => {
            if (value === undefined || value === "") return undefined;
            const raw = Array.isArray(value) ? value.join(",") : value;
            if (typeof raw !== "string") return raw;
            const items = raw
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean);
            return items.length ? Array.from(new Set(items)) : undefined;
        },
        z
            .array(z.string().refine(isValid, invalidMessage))
            .max(
                MAX_DISCOVER_FILTER_VALUES,
                `Select at most ${MAX_DISCOVER_FILTER_VALUES} options.`,
            )
            .optional(),
    );
}

const groupInterestsSchema = z
    .array(z.string().refine(isInterestId, "Invalid interest."))
    .max(
        MAX_GROUP_INTERESTS,
        `Select at most ${MAX_GROUP_INTERESTS} interests.`,
    )
    .optional()
    .default([]);

export const languagePreferenceSchema = z.enum(SUPPORTED_LANGUAGES, {
    message: "Invalid language.",
});

const genderSchema = z
    .string()
    .trim()
    .refine(isGenderId, "Invalid gender.");

const birthdateSchema = z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
        message: "Invalid birthdate.",
    })
    .refine(
        (value) => {
            const age = calculateAge(value);
            return age !== null && age >= MIN_AGE;
        },
        { message: `You must be at least ${MIN_AGE} years old.` },
    )
    .refine(
        (value) => {
            const age = calculateAge(value);
            return age !== null && age <= MAX_AGE;
        },
        { message: "Invalid birthdate." },
    );

const languagesSchema = z
    .array(z.string().refine(isLanguageId, "Invalid language."))
    .min(1, "Select at least one language.")
    .max(MAX_LANGUAGES, `Select at most ${MAX_LANGUAGES} languages.`)
    .refine(
        (values) => new Set(values).size === values.length,
        "Languages cannot be repeated.",
    );

const languageLevelsSchema = z
    .record(
        z.string(),
        z.string().refine(isLanguageLevelId, "Invalid level."),
    )
    .refine(
        (levels) => Object.keys(levels).every(isLanguageId),
        "Invalid language.",
    )
    .refine(
        (levels) => Object.keys(levels).length <= MAX_LANGUAGES,
        `Select at most ${MAX_LANGUAGES} languages.`,
    );

export function languageLevelsMatchLanguages(
    languages: string[] | undefined,
    levels: Record<string, string> | undefined,
): boolean {
    if (!levels) return true;
    const allowed = new Set(languages ?? []);
    return Object.keys(levels).every((code) => allowed.has(code));
}

const countrySchema = z
    .string()
    .trim()
    .regex(/^[A-Z]{2}$/, "Invalid country.");

const citySchema = z
    .string()
    .trim()
    .min(1, "Enter your city.")
    .max(80, "City must be at most 80 characters.");

export const objectId = z
    .string()
    .refine((val) => /^[0-9a-fA-F]{24}$/.test(val), {
        message: "Invalid ID.",
    });

export const registerSchema = z
    .object({
        body: z.object({
            name: z
                .string()
                .min(2, "Nome deve ter pelo menos 2 caracteres.")
                .max(50, "Name must be at most 50 characters."),
            email: z
                .string()
                .email("Invalid email.")
                .max(100, "Email must be at most 100 characters."),
            password: z
                .string()
                .min(8, "Password must be at least 8 characters.")
                .max(128, "Password must be at most 128 characters."),
            acceptedTerms: z.literal(true, {
                message:
                    "You must accept the Terms of Service and Privacy Policy.",
            }),
            gender: genderSchema,
            birthdate: birthdateSchema,
            country: countrySchema,
            city: citySchema,
            languages: languagesSchema,
            languageLevels: languageLevelsSchema.default({}),
            language: languagePreferenceSchema.optional(),
        }),
    })
    .refine(
        (data) =>
            languageLevelsMatchLanguages(
                data.body.languages,
                data.body.languageLevels,
            ),
        {
            message: "Level provided for a language that was not selected.",
            path: ["body", "languageLevels"],
        },
    );

export const loginSchema = z.object({
    body: z.object({
        email: z.string().email("Invalid email."),
        password: z.string().min(1, "Password is required."),
    }),
});

export const preferencesSchema = z.object({
    body: z.object({
        language: languagePreferenceSchema,
    }),
});

export const profileSchema = z.object({
    body: z.object({
        name: z
            .string()
            .min(2, "Nome deve ter pelo menos 2 caracteres.")
            .max(50, "Name must be at most 50 characters."),
        email: z
            .string()
            .email("Invalid email.")
            .max(100, "Email must be at most 100 characters."),
        currentPassword: z
            .string()
            .max(128, "Password must be at most 128 characters.")
            .optional()
            .default(""),
    }),
});

export const locationSchema = z.object({
    body: z.object({
        country: z
            .string()
            .regex(/^[A-Z]{2}$/, "Invalid country.")
            .nullable()
            .optional(),
        city: z
            .string()
            .trim()
            .max(80, "City must be at most 80 characters.")
            .nullable()
            .optional(),
    }),
});

export const confirmEmailChangeSchema = z.object({
    body: z.object({
        token: z.string().min(1, "Token is required."),
    }),
});

export const passwordSchema = z.object({
    body: z.object({
        currentPassword: z
            .string()
            .min(1, "Current password is required.")
            .max(128, "Password must be at most 128 characters."),
        newPassword: z
            .string()
            .min(8, "New password must be at least 8 characters.")
            .max(128, "New password must be at most 128 characters."),
    }),
});

export const accountSchema = z.object({
    body: z.object({
        password: z
            .string()
            .min(8, "Password must be at least 8 characters.")
            .max(128, "Password must be at most 128 characters."),
    }),
});

export const directRoomSchema = z.object({
    body: z.object({
        userId: objectId,
    }),
});

export const deleteRoomParams = z.object({
    params: z.object({
        id: objectId,
    }),
});

export const conversationReadSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({}).strict().optional(),
});

export const createGroupRoomSchema = z.object({
    body: z.object({
        name: z
            .string()
            .trim()
            .min(2, "Nome deve ter pelo menos 2 caracteres.")
            .max(50, "Name must be at most 50 characters."),
        description: z
            .string()
            .trim()
            .max(200, "Description must be at most 200 characters.")
            .optional()
            .default(""),
        participantIds: z
            .array(objectId)
            .max(50, "Maximum 50 participants per group.")
            .optional()
            .default([]),
        visibility: z
            .enum(["private", "public"])
            .optional()
            .default("private"),
        interests: groupInterestsSchema,
    }),
});

export const patchVisibilitySchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        visibility: z.enum(["private", "public"], {
            message: "Invalid visibility.",
        }),
    }),
});

export const updateConversationPreferencesSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z
        .object({
            pinned: z.boolean({ message: "Invalid pinned value." }).optional(),
            muted: z.boolean({ message: "Invalid muted value." }).optional(),
            archived: z
                .boolean({ message: "Invalid archived value." })
                .optional(),
        })
        .strict()
        .refine(
            (data) =>
                data.pinned !== undefined ||
                data.muted !== undefined ||
                data.archived !== undefined,
            { message: "At least one preference must be provided." },
        ),
});

export const publicRoomsQuerySchema = z.object({
    query: z.object({
        q: z
            .string()
            .trim()
            .max(100, "Search term must be at most 100 characters.")
            .optional()
            .default(""),
        interests: csvFilterSchema(isInterestId, "Invalid interest."),
        activeWithin: z
            .enum(["24h", "7d", "30d"], {
                message: "Invalid activity period.",
            })
            .optional(),
        sort: z
            .enum(["active", "popular", "new", "name"], {
                message: "Invalid sort.",
            })
            .default("active"),
        page: z.coerce
            .number()
            .int()
            .min(1, "Page must be at least 1.")
            .max(100, "Page must be at most 100.")
            .default(1),
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(50, "Limit must be at most 50.")
            .default(12),
    }),
});

export const updateGroupRoomSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        name: z
            .string()
            .trim()
            .min(2, "Nome deve ter pelo menos 2 caracteres.")
            .max(50, "Name must be at most 50 characters.")
            .optional(),
        description: z
            .string()
            .trim()
            .max(200, "Description must be at most 200 characters.")
            .optional(),
        interests: z
            .array(z.string().refine(isInterestId, "Invalid interest."))
            .max(
                MAX_GROUP_INTERESTS,
                `Select at most ${MAX_GROUP_INTERESTS} interests.`,
            )
            .optional(),
    }),
});

export const addMemberSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        userId: objectId,
    }),
});

export const removeMemberParams = z.object({
    params: z.object({
        id: objectId,
        userId: objectId,
    }),
});

export const addAdminSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        userId: objectId,
    }),
});

export const removeAdminParams = z.object({
    params: z.object({
        id: objectId,
        userId: objectId,
    }),
});

export const messagesQuerySchema = z.object({
    params: z.object({
        roomId: objectId,
    }),
    query: z.object({
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(100, "Limit must be at most 100.")
            .default(50),
        before: z.string().datetime("Invalid date.").optional(),
        beforeId: objectId.optional(),
    }),
});

export const messageSearchQuerySchema = z.object({
    params: z.object({
        roomId: objectId,
    }),
    query: z.object({
        q: z
            .string()
            .max(100, "Search term must be at most 100 characters.")
            .optional()
            .default(""),
        filter: z
            .enum(["all", "mentions"])
            .optional()
            .default("all"),
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(50, "Limit must be at most 50.")
            .default(20),
    }).refine((data) => {
        if (data.filter === "all" && !data.q.trim()) {
            return false;
        }
        return true;
    }, "Search term is required when filter is not 'mentions'."),
});

export const searchQuerySchema = z.object({
    query: z.object({
        q: z
            .string()
            .min(1, "Search term is required.")
            .max(100, "Search term must be at most 100 characters."),
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(50, "Limit must be at most 50.")
            .default(20),
    }),
});

// Busca global de mensagens (texto livre, permite @ e 1+ caracteres).
export const messageSearchAllQuerySchema = searchQuerySchema;

export const userSearchQuerySchema = z.object({
    query: z.object({
        q: z
            .string()
            .trim()
            .min(3, "Enter at least 3 characters to search.")
            .max(50, "Search term must be at most 50 characters.")
            .refine((val) => !val.includes("@"), {
                message:
                    "Search by name or #ID. Email search is disabled.",
            }),
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(50, "Limit must be at most 50.")
            .default(20),
    }),
});

export const userSuggestionsQuerySchema = z.object({
    query: z.object({
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(12, "Limit must be at most 12.")
            .default(8),
    }),
});

export const discoverQuerySchema = z.object({
    query: z
        .object({
            q: z.preprocess(
                (value) =>
                    typeof value === "string" && value.trim() === ""
                        ? undefined
                        : value,
                z
                    .string()
                    .trim()
                    .min(3, "Enter at least 3 characters to search.")
                    .max(50, "Search term must be at most 50 characters.")
                    .refine((val) => !val.includes("@"), {
                        message:
                            "Search by name or #ID. Email search is disabled.",
                    })
                    .optional(),
            ),
            country: z.preprocess(
                (value) =>
                    typeof value === "string" && value.trim() === ""
                        ? undefined
                        : value,
                z
                    .string()
                    .trim()
                    .transform((value) => value.toUpperCase())
                    .refine((value) => /^[A-Z]{2}$/.test(value), "Invalid country.")
                    .optional(),
            ),
            city: z.preprocess(
                (value) =>
                    typeof value === "string" && value.trim() === ""
                        ? undefined
                        : value,
                z
                    .string()
                    .trim()
                    .min(1, "Enter a city.")
                    .max(80, "City must be at most 80 characters.")
                    .optional(),
            ),
            languages: csvFilterSchema(isLanguageId, "Invalid language."),
            interests: csvFilterSchema(isInterestId, "Invalid interest."),
            activeWithin: z
                .enum(["24h", "7d", "30d"], {
                    message: "Invalid activity period.",
                })
                .optional(),
            sort: z
                .enum(["active", "recent", "name"], {
                    message: "Invalid sort.",
                })
                .default("active"),
            page: z.coerce
                .number()
                .int()
                .min(1, "Page must be at least 1.")
                .max(20, "Page must be at most 20.")
                .default(1),
            limit: z.coerce
                .number()
                .int()
                .min(1, "Limit must be at least 1.")
                .max(24, "Limit must be at most 24.")
                .default(12),
        })
        .superRefine((data, ctx) => {
            if (data.city && !data.country) {
                ctx.addIssue({
                    code: "custom",
                    message: "Select a country to filter by city.",
                    path: ["city"],
                });
            }
        }),
});

export const resendVerificationSchema = z.object({
    body: z.object({
        email: z
            .string()
            .email("Invalid email.")
            .max(100, "Email must be at most 100 characters."),
    }),
});

export const forgotPasswordSchema = z.object({
    body: z.object({
        email: z
            .string()
            .email("Invalid email.")
            .max(100, "Email must be at most 100 characters."),
    }),
});

export const resetPasswordSchema = z.object({
    body: z.object({
        token: z.string().min(1, "Token is required."),
        password: z
            .string()
            .min(8, "Password must be at least 8 characters.")
            .max(128, "Password must be at most 128 characters."),
    }),
});

export const blockUserParams = z.object({
    params: z.object({
        id: objectId,
    }),
});

export const statusSchema = z.object({
    body: z.object({
        status: z
            .string()
            .trim()
            .max(100, "Status must be at most 100 characters."),
    }),
});

export const aboutSchema = z
    .object({
        body: z.object({
            bio: z
                .string()
                .trim()
                .max(1000, "Bio must be at most 1000 characters.")
                .default(""),
            interests: z
                .array(
                    z
                        .string()
                        .refine(isInterestId, "Invalid interest."),
                )
                .max(
                    MAX_INTERESTS,
                    `Select at most ${MAX_INTERESTS} interests.`,
                )
                .refine(
                    (values) => new Set(values).size === values.length,
                    "Interests cannot be repeated.",
                )
                .default([]),
            gender: genderSchema.optional(),
            birthdate: birthdateSchema.nullable().optional(),
            country: countrySchema.nullable().optional(),
            city: citySchema.nullable().optional(),
            languages: languagesSchema.optional(),
            languageLevels: languageLevelsSchema.optional(),
            status: z
                .string()
                .trim()
                .max(100, "Status must be at most 100 characters.")
                .optional(),
        }),
    })
    .refine(
        (data) =>
            languageLevelsMatchLanguages(
                data.body.languages,
                data.body.languageLevels,
            ),
        {
            message: "Level provided for a language that was not selected.",
            path: ["body", "languageLevels"],
        },
    );

export const linkPreviewSchema = z.object({
    body: z.object({
        url: z
            .string()
            .url("Invalid URL.")
            .max(2048, "URL muito longa.")
            .refine((val) => {
                try {
                    const parsed = new URL(val);
                    return (
                        parsed.protocol === "http:" ||
                        parsed.protocol === "https:"
                    );
                } catch {
                    return false;
                }
            }, "Only http/https URLs are allowed."),
    }),
});

export const pushSubscribeSchema = z.object({
    body: z.object({
        endpoint: z.string().url("Invalid push endpoint."),
        keys: z.object({
            p256dh: z
                .string()
                .regex(/^[A-Za-z0-9_-]+$/, "Invalid p256dh key.")
                .min(1, "p256dh key is required."),
            auth: z
                .string()
                .regex(/^[A-Za-z0-9_-]+$/, "Invalid auth key.")
                .min(1, "Auth key is required."),
        }),
        userAgent: z.string().max(300).optional(),
    }),
});

export const pushUnsubscribeSchema = z.object({
    body: z.object({
        endpoint: z.string().url("Invalid push endpoint."),
    }),
});

export const aiSummarizeSchema = z.object({
    params: z.object({
        roomId: objectId,
    }),
    body: z
        .object({
            limit: z.coerce
                .number()
                .int()
                .min(1, "Limit must be at least 1.")
                .max(200, "Limit must be at most 200.")
                .optional(),
            sinceMessageId: objectId.optional(),
            regenerate: z.boolean().optional(),
        })
        .default({}),
});

export const aiSuggestRepliesSchema = z.object({
    params: z.object({
        roomId: objectId,
    }),
    body: z
        .object({
            messageId: objectId.optional(),
            regenerate: z.boolean().optional(),
        })
        .default({}),
});

const postPaginationQuerySchema = z
    .object({
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(30, "Limit must be at most 30.")
            .default(20),
        before: z.string().datetime("Invalid date.").optional(),
        beforeId: objectId.optional(),
        media: z
            .enum(["true", "false"])
            .transform((value) => value === "true")
            .optional(),
    })
    .refine((data) => !data.before || !!data.beforeId, {
        message: "beforeId is required when before is provided.",
        path: ["beforeId"],
    })
    .refine((data) => !data.beforeId || !!data.before, {
        message: "before is required when beforeId is provided.",
        path: ["before"],
    });

const postFeedQueryShape = {
    limit: z.coerce
        .number()
        .int()
        .min(1, "Limit must be at least 1.")
        .max(30, "Limit must be at most 30.")
        .default(20),
    filter: z.enum(["all", "media", "mine"]).default("all"),
    sort: z.enum(["recent", "popular"]).default("recent"),
    before: z.string().datetime("Invalid date.").optional(),
    beforeLikes: z.coerce
        .number()
        .int()
        .min(0, "Invalid likes.")
        .optional(),
    beforeId: objectId.optional(),
};

type PostFeedCursorInput = {
    sort: "recent" | "popular";
    before?: string;
    beforeLikes?: number;
    beforeId?: string;
};

function refinePostFeedCursor(
    data: PostFeedCursorInput,
    ctx: z.RefinementCtx,
): void {
    if (data.sort === "popular") {
        if (data.before) {
            ctx.addIssue({
                code: "custom",
                message:
                    "before is not allowed when sorting by popular.",
                path: ["before"],
            });
        }
        if (data.beforeLikes === undefined && data.beforeId !== undefined) {
            ctx.addIssue({
                code: "custom",
                message:
                    "beforeLikes is required when beforeId is provided.",
                path: ["beforeLikes"],
            });
        }
        if (data.beforeLikes !== undefined && data.beforeId === undefined) {
            ctx.addIssue({
                code: "custom",
                message:
                    "beforeId is required when beforeLikes is provided.",
                path: ["beforeId"],
            });
        }
        return;
    }

    if (data.beforeLikes !== undefined) {
        ctx.addIssue({
            code: "custom",
            message:
                "beforeLikes is only allowed when sorting by popular.",
            path: ["beforeLikes"],
        });
    }
    if (data.before && !data.beforeId) {
        ctx.addIssue({
            code: "custom",
            message: "beforeId is required when before is provided.",
            path: ["beforeId"],
        });
    }
    if (data.beforeId && !data.before) {
        ctx.addIssue({
            code: "custom",
            message: "before is required when beforeId is provided.",
            path: ["before"],
        });
    }
}

export const postFeedQuerySchema =
    z.object(postFeedQueryShape).superRefine(refinePostFeedCursor);

export const postSearchQuerySchema = z
    .object({
        ...postFeedQueryShape,
        q: z
            .string()
            .trim()
            .min(2, "Busque por pelo menos 2 caracteres.")
            .max(100, "Search must be at most 100 characters."),
    })
    .superRefine(refinePostFeedCursor);

export const postSearchRequestSchema = z.object({
    query: postSearchQuerySchema,
});

export const trendingTopicsQuerySchema = z.object({
    query: z.object({
        limit: z.coerce
            .number()
            .int()
            .min(1, "Limit must be at least 1.")
            .max(10, "Limit must be at most 10.")
            .default(5),
    }),
});

const pollOptionsSchema = z
    .array(
        z
            .string()
            .trim()
            .min(1, "Fill in all poll options.")
            .max(100, "Option must be at most 100 characters."),
    )
    .min(2, "Enter at least 2 options.")
    .max(4, "Enter at most 4 options.")
    .refine(
        (options) =>
            new Set(options.map((option) => option.toLowerCase())).size ===
            options.length,
        { message: "Poll options cannot be repeated." },
    );

const pollInputSchema = z.object({ options: pollOptionsSchema });

const pollBodySchema = z
    .string()
    .trim()
    .optional()
    .transform((value, ctx) => {
        if (!value) return undefined;

        let parsed: unknown;
        try {
            parsed = JSON.parse(value);
        } catch {
            ctx.addIssue({
                code: "custom",
                message: "Invalid poll.",
            });
            return z.NEVER;
        }

        const result = pollInputSchema.safeParse(parsed);
        if (!result.success) {
            for (const issue of result.error.issues) {
                ctx.addIssue({
                    code: "custom",
                    message: issue.message,
                    path: ["options", ...issue.path],
                });
            }
            return z.NEVER;
        }

        return result.data;
    });

export const createPostSchema = z.object({
    body: z.object({
        content: z
            .string()
            .trim()
            .max(2000, "Post must be at most 2000 characters.")
            .optional()
            .default(""),
        clientPostId: z
            .string()
            .trim()
            .min(1, "Invalid post ID.")
            .max(64, "Invalid post ID.")
            .optional(),
        profileId: objectId.optional(),
        poll: pollBodySchema,
    }),
});

export const postsQuerySchema = z.object({
    query: postFeedQuerySchema,
});

export const postsByUserQuerySchema = z.object({
    params: z.object({
        userId: objectId,
    }),
    query: postPaginationQuerySchema.extend({
        authored: z
            .enum(["true", "false"])
            .transform((value) => value === "true")
            .optional(),
    }),
});

export const savedPostsQuerySchema = z.object({
    query: postPaginationQuerySchema,
});

export const profileStatsQuerySchema = z.object({
    params: z.object({
        userId: objectId,
    }),
});

export const postParamsSchema = z.object({
    params: z.object({
        id: objectId,
    }),
});

export const votePollSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        optionId: objectId,
    }),
});

export const commentsQuerySchema = z.object({
    params: z.object({
        id: objectId,
    }),
    query: z
        .object({
            limit: z.coerce
                .number()
                .int()
                .min(1, "Limit must be at least 1.")
                .max(30, "Limit must be at most 30.")
                .default(20),
            before: z.string().datetime("Invalid date.").optional(),
            beforeId: objectId.optional(),
        })
        .superRefine((data, ctx) => {
            if (data.before && !data.beforeId) {
                ctx.addIssue({
                    code: "custom",
                    message: "beforeId is required when before is provided.",
                    path: ["beforeId"],
                });
            }
            if (data.beforeId && !data.before) {
                ctx.addIssue({
                    code: "custom",
                    message: "before is required when beforeId is provided.",
                    path: ["before"],
                });
            }
        }),
});

export const createCommentSchema = z.object({
    params: z.object({
        id: objectId,
    }),
    body: z.object({
        content: z
            .string()
            .trim()
            .min(1, "Write a comment.")
            .max(500, "Comment must be at most 500 characters."),
        clientCommentId: z
            .string()
            .trim()
            .min(1, "Invalid comment ID.")
            .max(64, "Invalid comment ID.")
            .optional(),
    }),
});

export const commentParamsSchema = z.object({
    params: z.object({
        id: objectId,
        commentId: objectId,
    }),
});

export const friendParamsSchema = z.object({
    params: z.object({
        id: objectId,
    }),
});

export const friendUserParamsSchema = z.object({
    params: z.object({
        userId: objectId,
    }),
});

export const friendListQuerySchema = z.object({
    query: z
        .object({
            q: z
                .string()
                .trim()
                .max(50, "Search term must be at most 50 characters.")
                .optional()
                .default(""),
            limit: z.coerce
                .number()
                .int()
                .min(1, "Limit must be at least 1.")
                .max(50, "Limit must be at most 50.")
                .default(20),
            before: z.string().datetime("Invalid date.").optional(),
            beforeId: objectId.optional(),
        })
        .superRefine((data, ctx) => {
            if (data.before && !data.beforeId) {
                ctx.addIssue({
                    code: "custom",
                    message: "beforeId is required when before is provided.",
                    path: ["beforeId"],
                });
            }
            if (data.beforeId && !data.before) {
                ctx.addIssue({
                    code: "custom",
                    message: "before is required when beforeId is provided.",
                    path: ["before"],
                });
            }
        }),
});

export const friendRequestsQuerySchema = z.object({
    query: z.object({
        direction: z
            .enum(["incoming", "outgoing"], {
                message: "Invalid direction.",
            })
            .default("incoming"),
    }),
});

export const friendStatesQuerySchema = z.object({
    query: z.object({
        ids: z.preprocess(
            (value) => {
                if (value === undefined || value === null || value === "") {
                    return [];
                }
                const raw = Array.isArray(value) ? value.join(",") : value;
                if (typeof raw !== "string") return raw;
                const items = raw
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean);
                return Array.from(new Set(items));
            },
            z
                .array(objectId)
                .max(50, "Select at most 50 users."),
        ),
    }),
});


const activityReadIdsBodySchema = z
    .object({
        ids: z
            .array(objectId)
            .min(1, "Select at least one activity item.")
            .max(50, "Select at most 50 activity items.")
            .refine(
                (ids) =>
                    new Set(ids.map((id) => id.toLowerCase())).size ===
                    ids.length,
                "Activity IDs cannot be repeated.",
            ),
    })
    .strict();

const activityReadAllBodySchema = z
    .object({
        all: z.literal(true),
    })
    .strict();

export const activityListQuerySchema = z.object({
    query: z
        .object({
            limit: z.coerce
                .number()
                .int()
                .min(1, "Limit must be at least 1.")
                .max(30, "Limit must be at most 30.")
                .default(20),
            filter: z
                .enum(["all", "unread"], { message: "Invalid filter." })
                .default("all"),
            cursor: z
                .string()
                .min(1, "Invalid cursor.")
                .max(200, "Invalid cursor.")
                .optional(),
        })
        .strict(),
});

export const activityUnreadQuerySchema = z.object({
    query: z.object({}).strict(),
});

export const activityReadBodySchema = z.object({
    body: z.union([activityReadIdsBodySchema, activityReadAllBodySchema]),
});

export const messageContextSchema = z.object({
    params: z.object({
        roomId: objectId,
    }),
    query: z
        .object({
            messageId: objectId,
        })
        .strict(),
});
