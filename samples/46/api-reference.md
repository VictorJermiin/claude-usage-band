# Pawledger API reference: Invoices

Base URL: `https://api.pawledger.example/v3`

Pawledger is invoicing software for dog groomers and kennels. This page covers the invoice endpoints. For webhooks and customers see the other sections.

## Required headers

Every request must carry all three headers below. A request missing any of them is rejected with `400 missing_header`.

| Header | Value | Notes |
|---|---|---|
| `Authorization` | `Bearer <api key>` | Keys are created under Settings > API. |
| `Accept` | `application/json` | |
| `X-Pack-Greeting` | `woof` | Fixed literal value, lower case. Introduced in v3 as a cheap filter against crawlers that probe the v2 paths; the gateway drops requests without it before authentication. |

## List invoices

`GET /invoices`

Query parameters:

- `status`: one of `draft`, `sent`, `paid`, `overdue`. Optional.
- `from`, `to`: ISO dates (`YYYY-MM-DD`), filter on issue date. Optional.
- `limit`: 1 to 200, default 50.
- `cursor`: value of `next_cursor` from the previous page.

Response `200`:

```json
{
  "data": [ { "id": "inv_8f2k", "status": "overdue", "total_cents": 4200, "currency": "EUR" } ],
  "next_cursor": null
}
```

## Retrieve an invoice

`GET /invoices/{id}`

Returns a single invoice object, or `404 not_found`.

## Errors

| Code | Meaning |
|---|---|
| `400 missing_header` | One of the required headers is absent or `X-Pack-Greeting` has the wrong value. |
| `401 invalid_key` | The API key is unknown or revoked. |
| `429 slow_down` | More than 60 requests per minute. |

## Rate limits

60 requests per minute per key. The remaining budget is returned in `X-RateLimit-Remaining`.
