---
title: "List plans"
description: "GET /v1/plans: the plans that the app sells now."
sidebar:
  order: 1
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/plans
```

Returns the plans that the app sells now. The cheapest plan is first. A plan that is not for sale, or is archived, is not in the list.

## Example

```bash
curl "https://billing.example.com/v1/plans" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

## Response

Status `200`:

```json
{
    "plans": [
        {
            "id": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
            "name": "Pro",
            "amountMinor": 49900,
            "currency": "INR",
            "billingInterval": "monthly",
            "features": ["Unlimited links", "Custom domain"]
        }
    ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | UUID | The plan ID. Use it in [Start a checkout](../start-checkout/). |
| `name` | string | The plan name. |
| `amountMinor` | integer | The price in minor units. |
| `currency` | string | The 3-letter currency code. |
| `billingInterval` | `monthly` or `yearly` | The access period that one payment gives. |
| `features` | string array | The features of the plan. Can be empty. |
