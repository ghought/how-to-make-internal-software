---
title: Put the work where people already are
short: Where people are
minutes: 20
---

## Intro

A review queue nobody opens is worse than no queue, because it looks like someone is handling it. Build each part of the workflow around the place its user already spends the day.

At Fernhill, Jamie works the order desk and checks flagged orders first thing in the morning. Jamie needs to see quickly why something was flagged, and the PDF that settles it. Rosa runs the operation and asks "what's stuck?" several times a day. She doesn't want to work a queue. She wants an answer at a glance. The warehouse lives in Slack.

These are different jobs, so they get different surfaces: a review screen for the person deciding, a saved view or digest for the person supervising, and a notification only when someone needs to act. A notification that says "an order needs review" without saying which one, or why, just sends someone hunting.

## Assignment

Switch between two roles.

- **As Jamie (order desk):** clear the flagged orders correctly. The evidence for each decision is in the inbox and the PDFs.
- **As Rosa (manager):** answer "What's stuck?" without asking anyone.

Build whatever each of them needs: a review layout, a saved view, a Slack notification, or a digest.

## Evidence

- Monday's inbox, including Marcus's note about Saltbox pricing.
- The orders Jamie flagged this morning.
- Juniper's request to hold PO 4488.

## Check

Jamie's decisions match the evidence, Rosa can see everything that's stuck, and every alert says which order, whose it is, and why.

## How I'd build it

- **For Jamie:** the review queue sorted oldest first, with the reason at the top and the PDF beside the order. Approve, reject, or fix a value and approve, all without leaving the screen.
- **For Rosa:** a saved view called "What's stuck" that shows anything waiting on a person or on hold, oldest first. She opens it instead of asking.
- **For Slack:** a post to #orders only when something needs a person. It includes the customer, the PO, the reason, how long it's waited, and a link. The warehouse keeps its own #warehouse posts for orders that are ready to pick.

## When I'd change it

If Rosa lived in Slack and rarely opened the tracker, I'd send her a digest each morning and at 2 p.m. instead of building a view. If flags were rare, a couple a week, I'd skip the queue and post each one to Slack. If five people worked the desk, I'd add an owner to each flagged order so two people don't check the same one.
