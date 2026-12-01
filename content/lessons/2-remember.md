---
title: Decide what the business needs to remember
short: What to remember
minutes: 20
---

## Intro

A database is a promise about what the business will remember. A spreadsheet lets you be vague: one row can be an order, one product on an order, or a note to yourself. Software can't be vague, because other things depend on it. Totals, alerts, and the warehouse pick list all assume a row means one thing.

Start with the questions the business needs answered, then give each fact one home. When an order has three products, those aren't three orders. They aren't three columns called Product 1, Product 2, and Product 3 either. They're three *line items* that belong to one order. When two customers use the same PO number, the PO number alone can't tell you which order you're looking at.

You don't need the vocabulary yet. You need real records to test against. Saltbox sent a PO with three products, and Northgate sent a different PO with the same number. Build a model that holds both. Then ask it a question Rosa actually asks.

## Assignment

Change the tracker's data model so it can:

1. hold an order with several products,
2. keep Saltbox's PO 1182 separate from Northgate's PO 1182, and
3. answer: **how many 22-quart tubs (FS-22) are ordered but not shipped yet?** Rosa counts 22 from the paper POs.

Then run two weeks of November orders through it and check the records.

## Evidence

- Saltbox's PO 1182: three products on one PO.
- Northgate's PO 1182: same number, different customer.
- Saltbox's earlier PO 1176, which has already shipped.
- The current model: one Orders table, one product per row.

## Terms you'll meet

**Line item:** one product on one order. On Saltbox's PO 1182, "8 × FS-22 at $14.50" is a line item.

**Link:** a field that points at a record in another table. A line item links to its order, and an order links to its customer.

**Identity:** what makes two records "the same order." It's what the tracker uses to decide whether an email is about something it already knows.

## Check

The Saltbox order keeps all three products, the two PO 1182s stay separate, and "Ask your data" returns 22 for FS-22.

## How I'd build it

Three tables, with one optional fourth:

- **Orders**: one per customer purchase order. Holds the PO number, customer, status, dates, and the source email.
- **Line items**: one per product on an order, linked to its order. Holds the item, quantity, and the price *this customer* agreed to.
- **Customers**: one per account, linked from each order. Matching on the account means "Saltbox Cafe" and "Saltbox Café" are the same customer.
- **Products** (optional for now): the catalog. It's where list prices live, separate from the price on any one order.

An order is identified by **customer + PO number**. The price lives on the line item because that's what was agreed. The catalog price lives in Products because that's what the business charges by default. Rosa owns order status. Marcus owns any price that differs from the catalog.

## When I'd change it

If Fernhill often shipped part of an order, I'd add "quantity shipped" to each line item, because shipping would happen per line rather than per order. If they carried thousands of products with frequent price changes, the Products table would stop being optional. If every customer used unique, prefixed PO numbers, PO alone would work as identity. I'd still include the customer, because it costs nothing and prevents a bad week.
