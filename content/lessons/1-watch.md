---
title: Watch someone do the work
short: Watch the work
minutes: 15
---

## Intro

Before you design anything, watch the work happen. Not the version people describe in a meeting, the version that happens at 8:15 on a Monday with the inbox open.

People describe their work in summaries. Software has to handle the details they skip: the second copy of an email, the note in the margin, the customer who only writes to one person. Those details live in two places: in the evidence (inboxes, spreadsheets, notes) and in the heads of the people who do the work. You need both, because each person knows part of the story, and some of what they believe is wrong.

Your job this week is not to fix Fernhill. It's to understand one recurring problem well enough to name the smallest change that would help, and how you'd know it worked. Write that down in four lines. Everything you build in this course starts from that brief.

## Assignment

Rosa, Fernhill's operations manager, says the order tracker double-counts. Find out why. Then write a four-part brief: who you're helping, the recurring problem, the smallest useful change, and how you'll know it improved.

## Evidence

- The orders inbox: Monday and Tuesday's email, with attachments.
- Rosa's order spreadsheet, the one she actually runs the business from.
- Rosa and Marcus. They each know things the other doesn't.

## Check

You've talked to both Rosa and Marcus, found where the duplicates come from, and written a brief with a measure you could check next week.

## How I'd build it

**User:** Rosa. She types every PO into her spreadsheet and decides what ships.

**Problem:** The same PO reaches the orders inbox more than once. Marcus forwards POs that orders@ already received, and revisions come in on the same thread. The tracker counts each email as a new order, so totals are wrong and Rosa still re-types everything.

**Smallest change:** Customers keep emailing PDFs. The tracker recognizes a copy of a PO it already has, and shows Rosa a revision instead of creating another order.

**Measure:** Zero double-counted orders in a week of real email, and the Monday inbox finished by 9:30.

Notice what's not in the brief. I didn't ask Marcus to stop forwarding. He's protecting the customers who only email him, and the software can tell a copy from a new order. I also didn't propose a portal. Rosa was clear that customers won't use one.

## When I'd change it

If most of Fernhill's volume came from one large customer with an electronic order feed, I'd start with that feed instead of email. If Rosa were leaving next month, the user would be whoever replaces her, and I'd interview that person first. And if Marcus and Rosa disagreed about the problem, which they partly do, I'd write down both versions and let the evidence decide.
