import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

export interface PagePosition {
    createdAt: string;
    id: string;
}

export interface CursorPageRequest {
    limit: number;
    after: PagePosition | null;
}

export interface CursorPage<T> {
    items: T[];
    nextCursor: string | null;
}

const EncodedPosition = z.object({ createdAt: z.string().min(1).max(64), id: z.uuid() });

export const CursorPageQuery = z.object({
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
    cursor: z
        .string()
        .max(512)
        .optional()
        .transform((cursor, context) => {
            if (cursor === undefined) {
                return null;
            }
            const position = decodePosition(cursor);
            if (!position) {
                context.addIssue({ code: "custom", message: "cursor is not valid. Send the nextCursor value of the previous response." });
                return z.NEVER;
            }
            return position;
        }),
});

export function toCursorPageRequest({ limit, cursor }: z.infer<typeof CursorPageQuery>): CursorPageRequest {
    return { limit, after: cursor };
}

export function buildCursorPage<T>(rowsWithOneExtra: T[], limit: number, positionOf: (row: T) => PagePosition): CursorPage<T> {
    const hasMore = rowsWithOneExtra.length > limit;
    const items = rowsWithOneExtra.slice(0, limit);
    const lastItem = items.at(-1);
    return { items, nextCursor: hasMore && lastItem ? encodePosition(positionOf(lastItem)) : null };
}

function encodePosition(position: PagePosition): string {
    return Buffer.from(JSON.stringify(position)).toString("base64url");
}

function decodePosition(cursor: string): PagePosition | null {
    try {
        const parsed = EncodedPosition.safeParse(JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")));
        return parsed.success ? parsed.data : null;
    } catch {
        return null;
    }
}

export interface NumberedPageRequest {
    page: number;
    limit: number;
}

export interface NumberedPage<T> {
    data: T[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export function toNumberedPage<T>(rows: T[], { page, limit }: NumberedPageRequest, total: number): NumberedPage<T> {
    return { data: rows, page, limit, total, totalPages: Math.ceil(total / limit) };
}

export function offsetOf({ page, limit }: NumberedPageRequest): number {
    return (page - 1) * limit;
}
