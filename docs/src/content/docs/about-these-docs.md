---
title: "About these docs"
description: "These documents tell you how to install, operate, and integrate the billing-engine service."
---
These documents tell you how to install, operate, and integrate the billing-engine service.

## Document list

| Document | Type | Content |
|---|---|---|
| [Overview](../overview/) | Description | The function of the service, its parts, the terms, and the payment flow |
| [Installation](../installation/) | Procedure | Install, start, update, and stop the service |
| [Configuration](../configuration/) | Reference | All environment variables, HTTPS, and email |
| [Razorpay](../razorpay/) | Procedure and description | Connect Razorpay, and how the service processes payment events |
| [Dashboard](../dashboard/) | Procedure | Use the dashboard: apps, plans, payments, customers, and invoices |
| [Pricing page](../pricing-page/) | Description and procedure | The hosted pricing page of each app |
| [Integrate your application](../integrate-your-application/) | Procedure | Connect your application: checkout, access checks, and callback events |
| [API reference](../api-reference/) | Reference | All endpoints, request bodies, responses, events, and errors |
| [Billing rules](../billing-rules/) | Description | Order status, access periods, refunds, invoices, and jobs |
| [Security](../security/) | Description and procedure | Secrets, keys, signatures, and the rotation of secrets |
| [Operations](../operations/) | Procedure and reference | Logs, health, backups, failed jobs, and troubleshooting |
| [Add a payment provider](../add-payment-provider/) | Procedure | Add a new payment provider adapter |
| [Development](../development/) | Procedure | Source structure, development mode, tests, and builds |
| [Library mode](../library-mode/) | Description | Use billing-engine inside one Express application, without the service |

## Where to start

| You want to | Read |
|---|---|
| Install the service | [Installation](../installation/), then [Razorpay](../razorpay/) |
| Sell your first plan | [Dashboard](../dashboard/), then [Pricing page](../pricing-page/) |
| Connect an application | [Integrate your application](../integrate-your-application/) |
| Find an endpoint or an error code | [API reference](../api-reference/) |
| Correct a problem | [Operations](../operations/#troubleshooting) |

## Writing standard

These documents use ASD-STE100 Simplified Technical English (STE). If you change a document, obey these rules:

1. Write one instruction in each procedural sentence.
2. Write the instruction in the imperative (command) form.
3. Do not write more than 20 words in a procedural sentence.
4. Do not write more than 25 words in a descriptive sentence.
5. Use the active voice.
6. Use only the simple tenses: present, past, and future.
7. Do not use the "-ing" form of a verb, except in a technical name.
8. Use one word for one meaning. Use the terms in [Overview](../overview/#terms).
9. Do not write more than six sentences in a paragraph.
10. Write a warning or a caution before the step that it applies to.
11. Start a warning or a caution with a command. Then give the reason.

Technical names stay as they are in the code, for example `PUBLIC_URL` and `hub_jobs`.
