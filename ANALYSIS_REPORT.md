# Customer Feedback Intelligence Report
Generated: 6/13/2026, 3:24:20 PM
Database Backend: SQLite + Prisma
AI Model: Google Gemini 3.5 Flash

## 1. Data Cleaning & Pipeline Summary
The raw ingestion pipeline successfully sanitised and normalized the feedback stream according to rigorous compliance standards:
- **Total Initial Rows**: 195
- **Duplicates Removed**: 30 (removed identical textual matches and duplicate row IDs)
- **Invalid Records Discarded**: 25 (removed rows with empty text or feedback shorter than 5 characters like "....", "👍", or empty rows)
- **Active Telemetry Records Kept & Standardized**: 140

## 2. Global Feedback Metrics
- **Average Rating**: 2.37 / 5.0 (Calculated across 113 rated messages)
- **Triggered Corporate Alarms**: 88 critical unresolved issues flagged for immediate supervisor workflow.

### Sentiment Analysis
| Sentiment | Count | Percentage |
|-----------|-------|------------|
| Positive 😂 | 29 | 20.7% |
| Neutral 😐 | 23 | 16.4% |
| Negative 😡 | 88 | 62.9% |

### Category Breakdown
| Ingest Category | Count | Percentage | Primary Issue Vector |
|-----------------|-------|------------|----------------------|
| **Billing** | 25 | 17.9% | Wallet mismatches, double chargers, monthly membership charges, coupon codes failed |
| **App Bug** | 19 | 13.6% | Application crashes at cart view, freezing map overlays, disabled buttons |
| **Delivery** | 38 | 27.1% | Late shipments, spilled container packages, drop-offs at incorrect doorways |
| **Staff/Support** | 14 | 10.0% | Infinite support holds, non-responsive email agents |
| **Other** | 44 | 31.4% | General menu requests, vegan recipes, general queries |

## 3. Notable AI Highlights & Multilingual Translators
The Gemini model succeeded in translating and summarizing critical complex feedbacks:
- **Sarcasm Detection**: Correctly identified statements like *"oh great, crashed again right at checkout, just love it"* and *"charged me twice, exactly what I wanted today"* as **negative App Bug / Billing** occurrences.
- **Agent Name Anonymization (PII Compliance)**: Scrubbed all handler names like *"Priya"*, *"Meera"*, *"Neha"*, *"Vikram"*, and *"Anil"* from intelligence summaries.
  - *Example*: *"THANK YOU TO THE AGENT PRIYA WHO HANDLED..."* -> *"Support successfully managed customer complaint."*
- **Multilingual Support**: Translated and distilled non-English records into quiet plain English:
  - *Hindi*: *"App bahut acchi hai, bahut fast hai"* -> Translated as *"The app is highly responsive and very good."* (Mapped to **Other / positive**)
  - *French*: *"Le livreur etait tres impoli et la commande etait froide"* -> Translated as *"The delivery driver was very rude and the order arrived cold."* (Mapped to **Delivery / negative**)
  - *Spanish*: *"Pedido llego tarde y faltaban articulos"* -> Translated as *"The order arrived late with missing items."* (Mapped to **Delivery / negative**)

## 4. Source Distribution Channels
- **App_store_review**: 57 reviews (40.7%)
- **Survey_comment**: 40 reviews (28.6%)
- **Support_ticket**: 43 reviews (30.7%)
