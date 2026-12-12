# Finding a second source

The risk agent returns a `discovery` suggestion for high-risk, single-source materials. A buyer can check the capability against the released drawing and submit the suggestion to `POST /api/sourcing/discover`. A null capability means the agent found no supported public search term. Use a supplier catalogue for those parts.

## Live search

With `MOCK_MODE=false`, an existing `OPENAI_API_KEY` and an `OPENAI_MODEL` that supports [web search](https://developers.openai.com/api/docs/guides/tools-web-search), send this JSON with an ingested component ID in place of `PART-ID`.

```json
{"part_id":"PART-ID","public_capability":"aluminium_die_casting","countries":["DE","PL"]}
```

Each explicit request can incur model and search costs. Only the standard industry phrase and fixed instructions go to the provider. The backend checks the requested capability against the local description or category before making the request. The [contract](discovery.ts) lists all supported terms. The search accepts up to three cited manufacturers, then filters countries and excludes suppliers already mapped by ID or matching name. A narrow filter can yield zero results.

Show the clickable `source` next to each evidence summary in `reasons`. Country, plant and capability are model interpretations of public claims. Open the source and verify the site, ownership, plant, revision and technical fit before contacting anyone. An alias can still represent an existing supplier. Search results carry no confirmed capacity, lead time or certification. Filtering on any of those excludes such leads.

## Offline replay and supplier directories

Use the same endpoint with `?mock=1` or `MOCK_MODE=true`. No external request runs. For a reproducible result replace both occurrences of `PART-ID` with the same known component ID and submit this fictional fixture.

```json
{
  "part_id":"PART-ID",
  "catalogue":{"suppliers":[{
    "supplier_id":"EXAMPLE-01","name":"Example Foundry","country":"DE",
    "source":"Offline fixture","part_ids":["PART-ID"],
    "annual_capacity":10000,"lead_days":20,"certifications":["ISO 9001"]
  }]},
  "annual_units":5000,"max_lead_days":25,"required_certifications":["ISO 9001"]
}
```

In live mode, omitting both `catalogue` and `public_capability` selects the optional HTTPS JSON feed in `SUPPLIER_CATALOG_URL`. Its response has the same shape as the `catalogue` object above. All filters run locally. If a provider fails or is disabled, look for `origin: "unavailable"` and a warning.

Every result stays `unverified`. The endpoint lists outstanding checks in `verification_required` and never sends mail, adds a supplier, awards volume, reduces risk or books savings.
