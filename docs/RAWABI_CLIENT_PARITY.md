# Rawabi to Phynxa client-panel parity

This document records the functional mapping used during the Phynxa redevelopment. Rawabi source is treated as behavioral reference only; Phynxa keeps its own tenant-safe API and schema.

| Rawabi customer area | Phynxa page | Implementation |
| --- | --- | --- |
| Customer dashboard | Dashboard | Live request, agent, document, and wallet metrics; recent applications and assigned agents |
| Service categories / request service | My services | Company-specific catalog, sub-services, priced workflow steps, and automatic eligible-agent assignment |
| My services and agents | My services / Assigned agents | Application quote snapshots, step statuses, agent identity/avatar, and real-time contact path |
| Family and staff | Family & staff | Customer-owned member CRUD with relationship, identity, contact, and optional access flag |
| Documents | Documents | Customer-scoped document list and expiry state |
| Wallet | Wallet | Customer-scoped transaction history and calculated balance |
| Communication | Messages | Linked-agent chat, support/complaints, attachments, voice recording, read state, and presence |
| AI chat | AI chat | Conversation history, new chat, attachments, drag/drop, paste, and voice recording |
| Meetings | Meetings | Scheduling, generated room link, responses, and 10-minute/start notifications |
| Notifications | Notifications | Persistent inbox, real-time updates, push registration, and read state |
| Settings | Settings | Shared profile, avatar, phone, and EN/AR/FR/UR locale update |

## Pricing authority

There is no editable top-level service price. Pricing belongs to each workflow step:

`step total = government fee + company fee + VAT`

`sub-service total = sum of active step totals`

When an application is created, every step and price is copied into `request_steps`. Later catalog edits therefore affect new applications only and cannot silently change an existing customer's accepted quote.

## Assignment authority

Every request uses the customer organization, selected sub-service, and `agent_service_allocations`. Phynxa reuses the customer's eligible assigned agent when possible, otherwise it selects the least-loaded eligible agent from the same company. It never falls back to another company.
