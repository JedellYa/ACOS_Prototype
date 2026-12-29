# Local demo assets

## GCOS sample pack shot

Drop one image here named **`gcos-sample.*`** — `.jpg`, `.png`, `.webp` or `.svg`:

    src/assets/gcos-sample.jpg

The Imagery · GCOS tab (step 5 of Workflow 1) picks it up automatically and shows it
in the image slot once a request is "delivered", watermarked **SAMPLE · NOT A REAL ASSET**.

With no file here the slot still works — it shows a labelled grey box instead, so the
build never depends on this image existing.

Square (1:1) suits the placeholder retailer spec best.

**Before adding one:** check it is not client-confidential. This folder is inside the
git repository, so anything put here travels with the project.
