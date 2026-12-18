---
title: "Errors"
description: "The error format and all error codes of the service."
sidebar:
  order: 21
---
All errors have this body:

```json
{ "error": { "code": "not_found", "message": "Plan 46344643-1d76-4c1f-af72-4bd95bd07cd8 not found" } }
```

Use `code` in your program. `message` is for persons, and it can change.

A validation error also contains `issues`, a list of the fields that are not valid.

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | A field or a parameter is not valid. |
| `401` | `invalid_api_key` | The API key is not there, is not correct, or was revoked. |
| `401` | `unauthenticated` | The dashboard session is not there or is not valid. |
| `401` | `invalid_credentials` | The username or the password is not correct. |
| `404` | `not_found` | The app, plan, order, subscriber, or subscription does not exist, or it belongs to a different app. |
| `409` | `conflict` | A different subscriber of the app has this email address or this `externalId`. |
| `409` | `setup_already_done` | An admin account exists. |
| `429` | None | Too many requests. The body is plain text. |
| `500` | `internal_error` | An unexpected error occurred. The log contains the details. |
| `502` | `provider_request_failed` | Razorpay rejected the request or did not respond. |
