# ACOS clickable prototype (concept demo)

A front-end-only concept demo of ACOS written-content generation: retailer-specific copy built from product facts, approved claims and brand guidelines, with human review, rule checks, approvals, versions and a clearly marked GCOS / integration boundary.

**Nothing is integrated. Everything mocked is labelled.** All data is invented sample data; generation is scripted.

## Run

```
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build
```

Requires Node 20+. No backend, no network calls.

## Swap the sample data

Edit **`src/data/sampleData.ts`** only: products, claims, guidelines, retailer rules, the scripted first draft, alternates used by "Regenerate", and the reuse sources.
The generation seam is `src/adapters/generation.ts` (`GenerationAdapter`); a real service would implement that interface.

## 5-minute walkthrough

1. **Select product** – pick *Sample Dove-style Product A*. (B and C show "not scripted".)
2. **Inputs** – facts, claims (one approved/not approved mix), brand guide, retailer rules, each tagged Mocked / Illustrative / Placeholder.
3. **Retailer** – the placeholder Amazon-style rules.
4. **Generate** – scripted draft with a short fake delay.
5. **Review / edit** – split view. Hover a "Based on" chip to highlight its source input. **Feature bullet 3 deliberately fails** (unapproved claim, avoided term). Edit it, or Regenerate it – only that element changes. Try Lock, *Copywriter tools* (source note, rewrite), and *Reuse from…* (sample master → variant, or Sample Retailer B → Amazon-style, with highlighted changes).
6. **Revisions + diff** – version list, compare to previous or current draft, restore, audit log.
7. **Approve** – switch role to *Reviewer*, approve elements (blocked while checks fail), then *Approver* to approve the package. Edit any element afterwards and approval is withdrawn for that element and the package; other elements stay approved.
8. **Handoff** – approved copy beside dashed "Not implemented" boxes (GCOS, repositories, TAP, syndication), a boundary table and open questions.

Also: **Architecture map** (top bar) – five columns tagged *works with sample data / simulated / placeholder / not implemented*; click an item to jump to its screen. **Reset demo** clears everything; theme toggle is top right. State persists in the browser's localStorage.

## What is mocked

| Area | Status |
|---|---|
| Product facts, claims, guide, retailer rules | Invented sample content (Mocked / Illustrative / Placeholder) |
| Content generation | Scripted outputs + artificial delay; no model called |
| Rule checks, diff, versions, audit, locking, partial regenerate | Real logic running on sample data |
| Roles and approval | Simulated; no sign-in or permissions |
| GCOS, content repositories, TAP, syndication | Not implemented; named only, no formats or sequencing |
| Remediation of live content | Out of scope |

## Open questions (shown in the handoff screen)

- Text inside images when copy changes
- Where image alt text is written and stored
- Coverage of enhanced / rich content modules
- Creative impact when approved text changes later

## Workflow 2 · End-to-end request (process map v10)

Switch with the toggle at the top. It follows `ACOS_Process_Map_v10.pptx` (a working draft, not approved architecture): intake 00 → route 01 → rules and priority 02 → generate 03 (Route A) or provider copy B1/B2 (Route B) → pre-flight 04 → validation 05 → human approval 06 → publish 07 → send 08 (+ Syndigo feedback 11) → live check 09 → post-flight 10.

**What you can input at step 00:** retailer (3 samples); new or existing product (existing loads from a mock "ACOS data warehouse"); work type (new content creation, content enhancement, partial content creation with element tick-boxes); and four sources as text, upload (.txt) or "load sample": product information, approved claims, brand guidelines, **latest retailer guidelines**. ACOS reads them live (line formats are shown under each box), so limits, avoid-terms and claims in the checks come from what you entered. Submit with anything missing and the request is "returned to client" (R38).

**Things to try**
- Existing product A + Enhancement: compliant bullet is kept, thin or non-compliant elements are rewritten, with a diff against the existing text.
- New product + Route B + sample provider copy: fails validation at 05 (unapproved claim) and loops back to the provider.
- Partial: tick only Title and Keywords; everything else is out of scope.
- At 08, simulate a Syndigo rejection: "content" routes back to 00.
- *Process map coverage* and *Data warehouse log* buttons show what is real, simulated or not built, and the who/what/when trail.

**Groups of GTINs (Workflow 2).** One request can hold several GTINs. Step 00 has a products table, filled by ticking products from the mock warehouse (or the four ready-made sample groups), pasting a list (`GTIN, Function, Variant, Size, Name` per line), or uploading Excel/CSV (extra columns become per-GTIN facts). Rows are checked at intake (GTIN format, duplicates, missing function/variant/size) and the group is classified: shape 1 same variant / different function, 2 same function / different variant, 3 sizes only, 4 mixed (size only counts as a difference when it varies within the same function and variant). Each GTIN keeps its own content, checks, version, approval and send status. Product info can be shared (the group box) with per-GTIN lines overriding it; claims, brand and retailer guidelines are group-wide (a claim line can be limited with `Applies to Variant=Vanilla: …`).
- **One brand per request.** The first field at step 00 is Brand (the `/sot/brands` folders plus "Demo (sample brand)"). Every GTIN in the request belongs to that brand, so its claims and brand guidelines can never be applied to another brand's GTIN. The tick list shows only that brand's warehouse GTINs (Knorr: its 3 Bone Broth GTINs; Demo: the 8 sample GTINs, with the shape buttons and "Add sample new product"; Vaseline, Axe, TRESemmé have none yet, so "paste or upload a list"). Pasted or uploaded rows inherit the request brand; an optional 6th field / `Brand` column is read. A row whose brand differs, or whose GTIN the warehouse holds under another brand, is rejected with "belongs to X, this request is for Y" (typing such a GTIN into the table is flagged the same way at intake). Unknown GTINs are accepted under the request brand. Changing the brand when products or loaded sources exist asks first, then clears the products and the product-information / claims / brand-guideline sources (retailer guidelines stay). Submit is blocked while no brand is chosen. The brand shows in the group banner, the GTIN bar and the request log.
- Steps 02–10 show a GTIN tab bar with status dots; 02 is a ranked work list; 04–06 show an elements × GTINs matrix ("same text as N others").
- Step 06 editor: choose where an edit applies (this GTIN, same function, same variant, same function + variant, all, or selected). Editing a single GTIN marks the element *overridden*; later group edits skip it unless "include overridden" is ticked. A warning appears when the text names a variant or size that differs in a target. "Approve all passing" leaves failing GTINs behind.
- 07–09 work per GTIN with "build / send all approved"; a Syndigo rejection affects only the open GTIN; the weekly report marks every sent GTIN live.
- Single-GTIN requests work as before. Workflow 1 is unchanged. Everything is in-browser and simulated.

**Multi-retailer requests (Workflow 2).** One product is sold on Amazon, Walmart, Target and elsewhere, so one request can now hold one **lane per retailer**: Amazon, Walmart, Target and **Generic (all other retailers)** (the baseline guidelines), plus the sample retailers. At step 00 "Retailers for this request" is a set of checkboxes (at least one). GTINs, product info, claims and brand guidelines are shared; each lane has its own retailer guidelines, content, checks, comments, approval/lock, file, send, rejection, live date and step position (Amazon can be at 07 while Walmart is at 04).
- **Guidelines per retailer.** The source library shows one "Retailer guidelines · <retailer>" card per ticked retailer. The latest file is ticked and loaded into that retailer's lane automatically; tick another file and press *Load selected* to use an older version, or *Upload files* to save a new one into `Retailers/<Retailer>/retailer-guidelines`. Each card shows "Using <file>". Submit lists every lane that still lacks guidelines.
- **Lane tabs** appear under the header with 2+ retailers: one tab per retailer with a status chip (step, "N failing", approved, sent, live) and "+ Add retailer". Steps 00–02 are shared ("shared by all retailers"); from 03 the page names the active lane. The active GTIN is kept per lane.
- **Step 03**: "Generate all retailers (N lanes)" writes every unlocked GTIN in every lane with that lane's own limits, avoid-terms and mandatory rules, so the wording differs by retailer. The buttons for one lane stay.
- **Steps 04 and 06**: *Compare retailers* shows element × retailer for the open GTIN: wording, character count against that retailer's limit, pass/fail, "same as N other"; click a cell to open that lane at the element.
- **Steps 06–08**: approval, file (`<GTIN>_<Retailer>_v<n>`) and send work per lane; "Approve all passing in every lane", "Build all approved lanes" and "Send all approved lanes" act across lanes. Locking one lane never locks another.
- The ranked work list (02) has a row per retailer × GTIN. Removing a retailer that already has content asks first; adding one never touches existing lanes. Old saved requests open as a single-retailer request. Still mocked: per-retailer agents, Syndigo/EDS formats, per-retailer images/A+.
- How it works in code: the active lane's data stays in the usual top-level fields (`retailerId`, `items`, `sources.retailer`, `step`); other lanes are parked in `lanes` and swapped in by `switchLane`. `inLane` runs any action against a parked lane; `lanesView` (store) parses and validates every lane.

**Source of truth library (Workflow 2, step 00, primary option).** Brand source files live in folders next to this project: `Unilever_Prototype/<Brand>/product-information | claims | brand-guidelines` (brands so far: Vaseline, Knorr, TRESemmé, Axe). Source files can be written for several GTINs at once: a line starting `Applies to GTIN=<gtin>:` (or `Variant=`, `Function=`, `Size=`) is used only for that GTIN, other lines for all (works in claims and product information). Knorr's three Bone Broth GTINs were typed out this way from their enhanced-content images (kept in `Knorr/product-information/reference`). Retailer guidelines are not kept in brand folders: they always come from the shared `Retailers/<Retailer>/retailer-guidelines` folders. At step 00 pick the brand and the prototype lists the files in each folder, pre-ticks the latest one, and loads the ticked files into the matching source box (replacing its text) using the same readers as the upload option. "Latest" = newest date written in the file name (e.g. `SIGNED 02.18.2025`); undated files rank after, by modified date. Drop a new file into a folder and press *Rescan folders*; add a brand by creating a new folder with those three sub-folders. Each input card also has an **Upload files** button: the file is saved into that brand's folder (never overwriting; a clash becomes `name (2).ext`), read, ticked and loaded. The old "upload / type them yourself" boxes are gone; a read-only "In use" preview shows what was read. Saving needs the Vite dev/preview server; otherwise the file is used for the session only. Upload guards: `X-ACOS-Upload: 1` header, same-origin only, extension allowlist (pdf, xlsx, xlsm, docx, pptx, csv, tsv, txt, md, json, xml, html), 250 MB cap, existing brand/category only. Retailers are chosen with checkboxes (one lane each, see Multi-retailer requests). The folders are served by a read-only endpoint in `sotPlugin.ts` (`/sot/...`, dev and `vite preview` only, confined to the category folder); set `ACOS_SOT_ROOT` to use a different root. Files over 60 MB are refused in the browser, and scanned/image-only PDFs have no text to read (the Vaseline Global Brand Book is one).

**External enrichment (Workflow 2, step 03): live Google and competitor keywords.** Two independent toggles, both **off by default**. With one on, *Retrieve now* runs a live public web search; the recommendations are then read off the result **on this machine**. Retrieval is remote, analysis is local, and the split is the point.

- **What leaves the machine:** one search phrase of at most 200 characters on a single line, built by `publicQuery` (`src/adapters/enrichmentRetrieval.ts`) from the product's *public identity* only — brand, name, variant, size, category, retailer. The panel shows the exact phrase that was sent, with its timestamp. `enrichPlugin.ts` **refuses** anything longer or multi-line, so product information, approved claims, brand guidelines and generated copy cannot be transmitted through it even by accident. The API credential lives only in that plugin; the client bundle holds no reference to it and the browser's only outbound path is same-origin `/enrich/search`.
- **What stays here:** the whole comparison. `src/domain/enrichment.ts` extracts content phrases from the retrieved public text, drops anything the baseline already says, ranks by how many retrieved pages used it, and screens every candidate through the same gate the generator applies to its own source facts (`unusableReason` in `domain/w2.ts`): avoid-terms, unapproved claims and retailer content rules. A refused candidate is shown with the reason and **can never be accepted**.
- **No invented numbers.** No public search result exposes search volume or ranking, so none is reported. The only measure is *observed usage* — "seen in 7 of 9 retrieved pages" — alongside a verbatim snippet, the source URL and the retrieval time.
- **Backed vs discovery.** A phrase counts as backed only when **every** meaningful word in it appears in the brand's own product information or approved claims. Backed phrases may enter the title, bullets and description. Everything else is a discovery term: it goes in the **keywords field only** and never into copy, where a reader would take it as a statement about the product. A competitor saying "fragrance free" is not evidence that ours is.
- **Accept / reject, then regenerate.** Only accepted, unblocked terms reach the generator. The baseline package is kept, and *Baseline against enriched* (`ComparisonView.tsx`) diffs them element by element, marking additions and removals and naming the recommendation, source URL and rationale behind each change — attributed to Google or competitor intelligence only where that recommendation actually went into the wording. Enriched content then continues through 04–10 unchanged; no validation or approval is bypassed.
- **Credential.** `ANTHROPIC_API_KEY` in a `.env` beside the project (gitignored), or in the environment; get one with `ant auth login` or from the Claude Console. **Without it nothing is faked**: retrieval answers "not live" with the reason, and the panel says so.

**Guideline compliance of generated copy (Workflow 2).** Besides the length limits and `Avoid:` terms, the library lines `Mandatory - <Title|Item Highlights|Bullets|Key features|Description|Keywords>: …` are now read into machine-checked rules (`src/domain/textRules.ts`): banned symbols and emoji, ALL CAPS, start-with-capital, no end punctuation, no word used more than twice, promo wording, URLs, pricing, retailer names, authenticity claims, HTML/lists/one paragraph, minimum characters and words, bullet counts, "no repeat of title wording", "bullets must not duplicate the description". Mandatory rules fail the check (and block approval); `Recommended` ones warn. The generator tries several wordings per element, repairs format (e.g. strips end punctuation), skips source facts/claims that would break a rule, and keeps the first wording that passes; it never invents text, so when the sources hold too little (e.g. a 150-word description from a few facts) the check fails and says so. Sentences the prototype cannot check (e.g. "brand first", "no competitor references") are listed in a *Human review* warning at step 05 instead of being dropped. Brand guidelines are enforced where they name words to avoid (`Avoid: …`, `Do not use: …`, `Never say "…"`); free-text brand guidance (tone, imagery in the PDFs) is context only and is not machine-checked. Rules for images, video, A+ and Brand Story are out of scope for text.

**Retailer guidelines library.** Retailer rules are shared by all brands, so they live in Unilever_Prototype/Retailers/<Retailer>/retailer-guidelines/ (Amazon, Walmart, Target, and an any-retailer baseline), split from PDP_Guidelines_Amazon_Walmart_Target.pptx. Each folder holds a rules file in the line format the prototype reads (hard limits, avoid-terms, and every mandatory/recommended rule as a note) plus a `reference/` sub-folder with the full extracted text. Picking one of these retailers at step 00 loads its latest file automatically; a new version dropped in the folder (put a date like `mm.dd.yyyy` in the file name) becomes the latest. Only the limits and avoid-terms are checked automatically; the other rules are shown as notes. Where the deck gives no limit (e.g. Walmart description, baseline bullets) the prototype's default limit applies.

Workflow 2 sample data is in `src/data/sampleDataW2.ts`; its generator seam is `src/adapters/templateGeneration.ts` (template text, no model).
**Uploading client files (Workflow 2, step 00):** each source box accepts files as received, several at once or by drag-and-drop: Excel (.xlsx/.xlsm), Word (.docx), PowerPoint (.pptx), PDF (text layer), CSV/TSV, JSON, XML, HTML, Markdown and text. They are read in the browser (nothing is uploaded anywhere) and converted to the line format ACOS reads; the converted text is shown in the box so it can be checked and edited. Tables are understood per box (e.g. a Claim + Status sheet marks rejected claims as unapproved; an Element + Max column sheet becomes limits). Not supported: legacy .xls/.doc/.ppt (save as the newer format) and scans or images (would need OCR). Code: src/domain/importFile.ts.
