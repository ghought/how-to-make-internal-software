---
title: The customer can keep sending the PDF
short: Keep the PDF
minutes: 15
---

## Intro

The tempting fix for messy email is to make customers stop sending it: build a portal, a form, an order page. Sometimes that's right. At Fernhill it isn't. Customers' purchasing systems produce PDFs, and Juniper's buyer has said she won't log into another portal. Email works for the people who send it.

So keep the part that works and fix the part that doesn't. Here, the inbox is fine. The problem is that the tracker treats every email as a new order. A PDF can arrive twice because Marcus forwarded it. It can arrive again with a new quantity because the customer changed their mind. Good software can tell a copy from a change, and keeps the paper trail either way.

Run the inbox through the tracker as it is and find where the $1,470 comes from. Then change the workflow and run the exact same emails again.

## Assignment

Juniper sent one purchase order, PO 4471, and later changed it from 12 carriers to 18. Make the tracker handle it correctly:

- Marcus's forward does not create a second order.
- The change to 18 isn't lost. It's applied, or waiting for someone to approve.
- All three emails stay attached to the order.
- Juniper's active order ends at 18 carriers, $630.

## Evidence

- Dana's original email and PO 4471 (12 × IFC-05 at $35).
- Marcus's forward of the same email.
- Dana's reply with a revised PO 4471 (18 × IFC-05).

## Check

Press **Run incoming orders**. The tests under the results tell you what happened to each email, and what changed since your last run.

## How I'd build it

- **Recognize orders by customer and PO number.** Not by who sent the email, which would make Marcus's forward look new.
- **Exact copies attach to the order they copy.** The forward is kept on the order's record, and no new order is created.
- **Changes go to review at first.** A revised PO with the same number shows up in the review queue, with the original and revised PDFs beside the order. One click applies it, and the active total doesn't change until then.
- **Show what's waiting, oldest first.** The person reviewing should never wonder what they missed yesterday.

Why review instead of applying the change automatically? A revision changes what the warehouse picks and what the customer is billed. In the first few weeks I want Rosa to see every one. Once she's approved twenty in a row without editing anything, I'd switch revised PDFs to automatic.

## When I'd change it

I'd apply revisions automatically from the start if they were frequent and always arrived as complete, numbered revised POs, like Dana's. I'd keep them in review if they arrived as free-text replies ("make it 18, maybe 20?"). And skipping every forwarded email only works if every customer copies orders@. Ask Marcus whether they do.
