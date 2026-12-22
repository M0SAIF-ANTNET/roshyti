# API reference

Base URL: `http://localhost:4000/api`  
Interactive docs (Swagger UI): `http://localhost:4000/api/docs`  
Generated from the running OpenAPI document: **61 paths, 77 operations**.

## Conventions

* **Auth**: `Authorization: Bearer <accessToken>` on every route except those marked *public*.
  Access tokens live 15 minutes; `POST /auth/refresh` rotates the refresh token (reuse revokes the whole family).
* **Money**: every amount is a decimal string in EGP, e.g. `"172.50"`. Never a float.
* **Pagination**: `?page=1&limit=20` (limit max 100). Responses carry `meta: { page, limit, total, totalPages, hasNextPage, hasPreviousPage }`.
* **Errors**: `{ statusCode, error, message, path, timestamp }`. Validation errors return `400` with a message array;
  Prisma unique violations map to `409`, missing records to `404`.
* **Roles**: `PATIENT`, `PHARMACY`, `ADMIN`. A wrong role is `403`; `ADMIN` is never implicit.
* **Simulated data**: seeded pharmacies, medicines, prices, stock and prescriptions are fictional and flagged `isSimulated: true`.

## Endpoints

### admin

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/admin/analytics` | Platform analytics: users, orders, revenue, pharmacies, inventory health | bearer |
| GET | `/api/admin/audit-logs` | Audit trail | bearer |
| GET | `/api/admin/config` | Platform configuration and effective business rules | bearer |
| PUT | `/api/admin/config` | Upsert one platform configuration value | bearer |
| GET | `/api/admin/inventory` | Monitor inventory across pharmacies | bearer |
| GET | `/api/admin/orders` | Review orders across the platform | bearer |
| GET | `/api/admin/pharmacies` | List pharmacies with their approval state | bearer |
| POST | `/api/admin/pharmacies/{id}/approve` | Approve a pending pharmacy | bearer |
| POST | `/api/admin/pharmacies/{id}/reject` | Reject a pending pharmacy | bearer |
| POST | `/api/admin/pharmacies/{id}/suspend` | Suspend an approved pharmacy | bearer |
| GET | `/api/admin/users` | List platform users | bearer |
| PATCH | `/api/admin/users/{id}` | Activate or suspend a user, or correct their name | bearer |

### auth

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | Sign in with email or Egyptian mobile number | public |
| POST | `/api/auth/logout` | Revoke the supplied refresh token | bearer |
| GET | `/api/auth/me` | Current authenticated user | bearer |
| POST | `/api/auth/password-reset/confirm` | Set a new password using the reset code | public |
| POST | `/api/auth/password-reset/request` | Create a password reset code (dev mode returns the code in the response) | public |
| POST | `/api/auth/refresh` | Rotate a refresh token and issue a new access token | public |
| POST | `/api/auth/register` | Register a patient account | public |
| POST | `/api/auth/register/pharmacy` | Register a pharmacy owner account; the pharmacy starts PENDING until an admin approves it | public |

### customers

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/customers/me` | Customer profile with saved addresses | bearer |
| PATCH | `/api/customers/me` | Update the customer profile | bearer |
| GET | `/api/customers/me/addresses` | List saved addresses | bearer |
| POST | `/api/customers/me/addresses` | Add a delivery address | bearer |
| PATCH | `/api/customers/me/addresses/{addressId}` | Edit a saved address | bearer |
| DELETE | `/api/customers/me/addresses/{addressId}` | Delete a saved address | bearer |
| POST | `/api/customers/me/addresses/{addressId}/default` | Make an address the default | bearer |

### health

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/health` | Liveness and database connectivity probe | public |

### inventory

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/pharmacies/me/inventory` | List this pharmacy inventory with available quantities | bearer |
| POST | `/api/pharmacies/me/inventory` | Add a medicine to the inventory | bearer |
| POST | `/api/pharmacies/me/inventory/import` | Bulk import or update stock from CSV text | bearer |
| GET | `/api/pharmacies/me/inventory/reservations` | Active reservations held against this pharmacy inventory | bearer |
| PATCH | `/api/pharmacies/me/inventory/{id}` | Update stock or price for one inventory row | bearer |
| DELETE | `/api/pharmacies/me/inventory/{id}` | Remove an inventory row that has no active reservations | bearer |
| GET | `/api/pharmacies/me/inventory/{id}/history` | Change history for one inventory row | bearer |

### medicines

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/medicines` | Search the catalog by brand, generic name, ingredient, manufacturer or identifier | public |
| POST | `/api/medicines` | Add a catalog entry (admin) | bearer |
| GET | `/api/medicines/{id}` | Medicine details | public |
| PATCH | `/api/medicines/{id}` | Edit a catalog entry (admin) | bearer |
| DELETE | `/api/medicines/{id}` | Deactivate a catalog entry (admin soft delete) | bearer |
| GET | `/api/medicines/{id}/availability` | Pharmacy offers with unreserved stock for this medicine | public |

### notifications

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/notifications` | My notifications | bearer |
| POST | `/api/notifications/read-all` | Mark every notification as read | bearer |
| POST | `/api/notifications/{id}/read` | Mark one notification as read | bearer |

### optimization

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/optimization/plans/{planId}` | One plan with per-pharmacy allocations | bearer |
| POST | `/api/optimization/requests` | Build a fulfillment plan set for a confirmed prescription (lowest cost, fastest, fewest pharmacies) | bearer |
| GET | `/api/optimization/requests/{id}` | One optimization request with its stored plans | bearer |
| GET | `/api/optimization/requests/{id}/plans` | Plans produced by an optimization request | bearer |

### orders

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| POST | `/api/orders` | Create an order from a chosen fulfillment plan (reserves stock atomically) | bearer |
| GET | `/api/orders` | My orders | bearer |
| GET | `/api/orders/{id}` | Order detail with allocations, payments and status timeline | bearer |
| POST | `/api/orders/{id}/cancel` | Cancel an order inside the configured cancellation window (releases stock) | bearer |
| POST | `/api/orders/{id}/payment` | Charge the mock payment provider for a card order | bearer |
| GET | `/api/orders/{id}/timeline` | Status timeline for one order | bearer |

### pharmacies

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/pharmacies` | Public directory of approved pharmacies (optional distance filter) | public |
| GET | `/api/pharmacies/me` | The pharmacy linked to the signed-in staff account | bearer |
| PATCH | `/api/pharmacies/me` | Update the pharmacy profile, delivery settings and service radius | bearer |
| GET | `/api/pharmacies/me/hours` | Operating hours | bearer |
| PUT | `/api/pharmacies/me/hours` | Replace the full weekly operating-hours schedule | bearer |
| GET | `/api/pharmacies/{id}` | Public pharmacy profile | public |

### pharmacy-portal

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| GET | `/api/pharmacy/orders` | Orders allocated to my pharmacy | bearer |
| GET | `/api/pharmacy/orders/{id}` | One allocated order, scoped to my pharmacy lines only | bearer |
| POST | `/api/pharmacy/orders/{id}/confirm` | Confirm the allocated items | bearer |
| POST | `/api/pharmacy/orders/{id}/reject` | Reject the allocated items with a reason (releases their stock) | bearer |
| POST | `/api/pharmacy/orders/{id}/status` | Advance the order: PROCESSING, READY_FOR_PICKUP, OUT_FOR_DELIVERY or COMPLETED | bearer |

### prescriptions

| Method | Path | Description | Auth |
| --- | --- | --- | --- |
| POST | `/api/prescriptions` | Create a prescription by entering its medicines manually | bearer |
| GET | `/api/prescriptions` | List my prescriptions | bearer |
| GET | `/api/prescriptions/{id}` | One prescription with items, files, optimization requests and orders | bearer |
| PATCH | `/api/prescriptions/{id}` | Edit prescription header fields while it is still a draft | bearer |
| POST | `/api/prescriptions/{id}/cancel` | Cancel a prescription that has no open order | bearer |
| POST | `/api/prescriptions/{id}/confirm` | Confirm the prescription so it can be optimized | bearer |
| POST | `/api/prescriptions/{id}/files` | Attach a JPG, PNG or PDF prescription file (stored privately, not web-served) | bearer |
| GET | `/api/prescriptions/{id}/files/{fileId}` | Download one of my prescription files (authenticated stream) | bearer |
| DELETE | `/api/prescriptions/{id}/files/{fileId}` | Delete one of my prescription files | bearer |
| POST | `/api/prescriptions/{id}/items` | Add one medicine to a draft prescription | bearer |
| PATCH | `/api/prescriptions/{id}/items/{itemId}` | Edit one prescription item | bearer |
| DELETE | `/api/prescriptions/{id}/items/{itemId}` | Remove one prescription item | bearer |
