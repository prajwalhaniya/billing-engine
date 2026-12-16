export type HubErrorCode =
    | "unauthenticated"
    | "invalid_credentials"
    | "invalid_api_key"
    | "setup_already_done"
    | "not_found";

const HTTP_STATUS_BY_CODE: Record<HubErrorCode, number> = {
    unauthenticated: 401,
    invalid_credentials: 401,
    invalid_api_key: 401,
    setup_already_done: 409,
    not_found: 404,
};

export class HubError extends Error {
    readonly code: HubErrorCode;
    readonly httpStatus: number;

    constructor(code: HubErrorCode, message: string) {
        super(message);
        this.name = "HubError";
        this.code = code;
        this.httpStatus = HTTP_STATUS_BY_CODE[code];
    }
}

export function notFound(what: string): HubError {
    return new HubError("not_found", `${what} not found`);
}
