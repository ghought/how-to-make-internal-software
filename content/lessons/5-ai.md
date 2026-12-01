---
title: Decide what AI gets to do
short: What AI does
minutes: 20
---

## Intro

AI is good at reading a purchase order. It isn't responsible for one. Those are different things, and your design should keep them apart.

Reading means interpreting a document: pulling out a quantity, or noticing that an email asks about delivery. That's where AI earns its keep. Acting is a separate decision for each action: creating an order, using a value it isn't sure of, guessing what an unknown code means, promising a customer a date. Some of those are cheap to undo. A promise to a customer isn't.

The trap is confidence. A reading can be clean, confident, and wrong. Checking it against something the business already knows, like the catalog price, the customer's usual order, or the warehouse schedule, catches mistakes that confidence never will.

Five purchase orders will arrive exactly the same way every time you run them. Decide what AI may do on its own, then watch what happens.

## Assignment

Decide which actions AI can take automatically and which need a person. When you're done:

- The clean order goes straight through.
- Nothing becomes a real order based on a value nobody checked.
- Nobody is promised a delivery date the warehouse can't keep.

## Evidence

- Five purchase orders: a clean one, a smudged fax, an unknown product code, a delivery-date request, and a clean-looking one with a hidden problem.
- Dale's delivery route sheet for the week.
- For each email: what AI read, where it read it, what it did, and why.

## Check

Run incoming orders. Each fixture shows the values AI extracted, the source, the action, and whether the outcome was right for the business.

## How I'd build it

- **Create orders from clean POs automatically.** That's the whole point.
- **Values AI isn't sure about go to a person.** The smudged quantity waits, and a person reads the fax.
- **Unknown codes go to a person,** with AI's best guess shown but not applied.
- **Delivery dates: AI reads, a person promises.** AI drafts the reply, and someone checks Dale's route sheet before it goes out.
- **Check prices against the catalog.** The $4.80 misread was confident and looked fine. Only a business check catches it.

## When I'd change it

If Fernhill kept a reliable delivery calendar in the system, I'd let AI answer date questions for routes with room and send the rest to a person. If one customer always wrote the same odd code, say Juniper writing "05R" for red, I'd add a mapping for that customer instead of reviewing it every time. And early on, with low volume, I might keep a person glancing at every order for a few weeks just to build trust. Then I'd turn it off on purpose.
