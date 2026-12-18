---
title: "Health check"
description: "GET /health: find if the service operates."
sidebar:
  order: 3
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /health
```

Returns `200 { "status": "ok" }` when the service accepts requests. It needs no authentication. Use it in a monitor or in a load balancer.
