export type ServerErrorCode =
    | "unauthenticated"
    | "invalid_credentials"
    | "invalid_api_key"
    | "setup_already_done"
    | "conflict"
    | "not_found";

const HTTP_STATUS_BY_CODE: Record<ServerErrorCode, number> = {
    unauthenticated: 401,
    invalid_credentials: 401,
    invalid_api_key: 401,
    setup_already_done: 409,
    conflict: 409,
    not_found: 404,
};

export class ServerError extends Error {
    readonly code: ServerErrorCode;
    readonly httpStatus: number;

    constructor(code: ServerErrorCode, message: string) {
        super(message);
        this.name = "ServerError";
        this.code = code;
        this.httpStatus = HTTP_STATUS_BY_CODE[code];
    }
}

export function notFound(what: string): ServerError {
    return new ServerError("not_found", `${what} not found`);
}
