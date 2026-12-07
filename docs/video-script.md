# Video script: Fan 360° in 2 minutes

> `make video` renders an automated version of this plan (synthetic voice + captions, and a
> captions-only version to record a real voice over). Its narration lives in
> `dashboard/scripts/video.mjs`.

Format: screen recording of the dashboard with voice-over, 1600×900, no music under the voice.
Tone: calm, concrete, business first. Speak about the club's problems, not about the tech.

---

## 0:00–0:30 · The problem (30 s)

| Time | Screen | Voice-over |
|---|---|---|
| 0:00 | Title card: *Fan 360° — demo* · "Fictitious data · unofficial" | "Hi, I'm Nicolas. This is a demo I built for the IT & Data Engineer role at Union." |
| 0:05 | Three plain boxes side by side (no logos): *Ticketing · Webshop · Newsletter* | "A club like Union knows its supporters through three tools that don't talk to each other: ticketing, the webshop and the newsletter." |
| 0:15 | The same boxes with sample messy rows: `JEAN.DUPONT@…`, `Dupond`, `B-1060`, a test order | "Same person, three spellings, two email addresses, a few test orders in the middle. So nobody can answer a simple question: *who are our fans, and who should we call?*" |
| 0:25 | Cut to the dashboard | "Here's what one view of the supporter looks like." |

## 0:30–1:30 · The demo (60 s)

| Time | Screen | Voice-over |
|---|---|---|
| 0:30 | **Overview**. Hover the "Unique supporters" tile | "10,263 customer records across the three tools are really 6,064 people. 2,372 season-ticket holders this season, a 72.8 % renewal rate." |
| 0:40 | Hover a December bar on the webshop chart | "The webshop peaks at the kit launch, at Christmas and at the end of the season: that's when to talk to these buyers." |
| 0:47 | **Opportunities**. Zoom on the headline | "This is the page that matters: 1,018 people buy in the shop but have never had a season ticket. 712 holders didn't renew." |
| 0:57 | Click **Export CSV** | "Each list has a value and exports in one click to the CRM or the newsletter tool. About 108 thousand euros is realistic with two campaigns." |
| 1:05 | **Fan profile**: search a name, open the example | "Every supporter has one profile: tickets, orders, newsletter. And here, *where each piece of data comes from*: this shop order used another email; it was linked on name and postcode." |
| 1:18 | **Data quality** | "And because data you can't trust is useless: what was cleaned, what was removed, and how accurate the matching is. 99.8 %, with a review queue for the doubtful cases." |

## 1:30–2:00 · What it would bring to the club (30 s)

| Time | Screen | Voice-over |
|---|---|---|
| 1:30 | README architecture diagram | "Under the hood: Python and SQL, a pipeline that runs in 20 seconds and is fully tested. At Union I'd build the same thing on the club's stack: Fabric or Data Factory, Power BI, a daily schedule, GDPR consents built in." |
| 1:45 | Back to the Opportunities page | "What it brings: a season-ticket campaign aimed at the right 1,000 people, a renewal call list ready in June, and numbers everyone in the club agrees on." |
| 1:55 | End card: name · demo-usg-5pib.vercel.app · github.com/NicolasEngels/demo-usg · "Fictitious data · not affiliated with RUSG" | "Thanks for watching. I'd love to build the real one with you." |

---

### Recording checklist
- Record on the live site (https://demo-usg-5pib.vercel.app/) or locally with `make demo` then
  `make dev`; browser at 1600×900, zoom 100 %, bookmarks bar hidden.
- Open the example fan from the Fan profile page (it has a name + postcode match).
- Record each section separately, cut in an editor; keep it under 2:00.
