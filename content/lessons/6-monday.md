---
title: Make it survive Monday
short: Survive Monday
minutes: 20
---

## Intro

Software doesn't fail during the demo. It fails on Monday morning, when a weekend of orders lands at once, a customer resends something, someone forwards something, and a service you depend on hiccups.

The question isn't whether something will go wrong. It's whether the next person can see what went wrong, fix it, and trust that fixing it didn't break something else. Retrying a failed step should be safe to do twice. If retrying an email creates a second order, people stop retrying, and failures just sit there.

Run a full Monday through what you've built. Find the failure. Fix it, then prove the fix didn't duplicate anything. Then write the note you'd want if you were taking over this desk tomorrow: what runs on its own, what needs a person, where to look when something breaks, and what you'd change next.

## Assignment

Run Monday, December 7. Then:

1. Find what failed and retry it.
2. Confirm every real order exists exactly once and the warehouse heard about each one once.
3. Write a handoff for the next operator.
4. Export your workflow: brief, model, rules, test results, and handoff.

## Evidence

- Five emails: a normal order, a new PO, Marcus's forward of it, a PO only Marcus received, and a revision.
- The activity log and #warehouse in Slack.

## Check

One order per real PO, Juniper's change captured, every active order posted to #warehouse once, a retry that didn't duplicate anything, and a handoff.

## How I'd build it

- **Every step checks whether it's already done.** A copy of a known PO attaches instead of creating. A warehouse post is re-sent only if it never went through. That's what makes a retry safe. Engineers call this *idempotent*: doing it twice has the same effect as doing it once.
- **Failures show up where people already look:** in the activity log, and in Rosa's "What's stuck" view.
- **Forwarded emails are processed, not skipped,** because some customers only email Marcus.
- **The handoff names owners.** Jamie works the review queue, Dale owns delivery dates, and Marcus owns price exceptions.

## When I'd change it

If a missed notification cost real money, say same-day delivery, I'd retry automatically after a short delay and alert a person after the second failure. With a few failures a month, a visible failed item and a retry button is enough. If Fernhill added a second inbox or an electronic order feed, I'd put the "have we seen this PO?" check in front of both.
