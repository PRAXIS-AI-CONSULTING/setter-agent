# Decisions Register

<!-- Append-only. Never edit or remove existing rows.
     To reverse a decision, add a new row that supersedes it.
     Read this file at the start of any planning or research phase. -->

| # | When | Scope | Decision | Choice | Rationale | Revisable? |
|---|------|-------|----------|--------|-----------|------------|
| D001 | M001 | scope | Active industry wedge | `dental`, `med_spa`, `real_estate` | Mirror the proven speed-to-lead commercial wedge instead of keeping Setter’s older coach/agency framing active in M001 | Yes — if sales evidence later proves a better wedge |
| D002 | M001 | arch | Operator surface | Internal-ops-first via existing admin API and checked-in runbooks | M001 is about deployable delivery truth, not building a new dashboard before the current API-first flow is proven | Yes — if internal ops proves insufficient |
| D003 | M001 | integration | Golden production stack | WhatsApp + HubSpot + Calendly | The first production proof must be narrow and credible instead of diluted across every supported combination | Yes — if a different stack becomes the actual first-client standard |
| D004 | M001 | arch | Deployment proof target | Railway single-service | This matches the current repo surfaces and keeps the first production proof simple and concrete | Yes — if the real deployment target changes before execution |
| D005 | M001 | scope | Old Setter wedge | Defer coaches / consultants / agencies / generic high-ticket positioning | Mixing both wedges would muddy requirements and sales packaging | Yes — revisit in a later milestone |
| D006 | M001 | pattern | Delivery strategy | Harden the existing brownfield runtime instead of rewriting or broadening parity | The repo already has real runtime seams; the urgent problem is truth, operability, and proof, not more architecture | No |
