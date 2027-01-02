# Routine ingestion pipeline

Downloads new DIU class routine PDFs to a temporary folder outside Git, scrubs PII, converts the table rows with xAI Grok, runs deterministic QA checks, and opens a Draft PR in GitHub Actions.

## Local setup

Use a virtual environment outside the repo (or in `/tmp`):

```sh
python3 -m venv /tmp/opendiu-routine-venv
/tmp/opendiu-routine-venv/bin/pip install -r scripts/routine/requirements.txt
```

## Required environment variables

Only `extract_grok.py` needs these:

- `XAI_API_KEY`: your xAI API key (never commit or hardcode it)
- `XAI_MODEL`: model ID to call (in GitHub Actions, set `vars.XAI_MODEL` or `secrets.XAI_MODEL`)
- `XAI_BASE_URL` *(optional)*: defaults to `https://api.x.ai/v1`

## Run locally (PDF stays outside Git)

```sh
# 1. Check noticeboard and download latest PDF to /tmp without updating state yet
python3 scripts/routine/fetch_notice.py \
  --download-dir /tmp/opendiu-routine \
  --report-file /tmp/opendiu-routine/qa_fetch.json \
  --no-write-state

# 2. Extract 18-column grid tables and scrub PII into scrubbed JSON outside Git
/tmp/opendiu-routine-venv/bin/python scripts/routine/parse_pdf.py \
  --pdf /tmp/opendiu-routine/<downloaded>.pdf \
  --output /tmp/opendiu-routine/parsed.json \
  --department cse

# 3. Convert scrubbed rows to draft RoutineFile JSON
export XAI_API_KEY="..."
export XAI_MODEL="..."
python3 scripts/routine/extract_grok.py \
  --input /tmp/opendiu-routine/parsed.json \
  --output /tmp/opendiu-routine/draft.json

# 4. Run deterministic QA checks (exits 1 on hard failures)
/tmp/opendiu-routine-venv/bin/python scripts/routine/validate_qa.py \
  --input /tmp/opendiu-routine/draft.json \
  --json-report /tmp/opendiu-routine/qa.json \
  --md-report /tmp/opendiu-routine/qa.md

# 5. Update last_seen.json ONLY after steps 2–4 succeed
python3 scripts/routine/fetch_notice.py \
  --write-state-from /tmp/opendiu-routine/qa_fetch.json \
  --semester "Fall 2026"
```

## Deferred state updates

`fetch_notice.py --no-write-state` prevents a failed parse, extraction, or QA run from marking a PDF as already processed. Run `fetch_notice.py --write-state-from <qa_fetch.json>` only after every downstream step succeeds.

`scripts/routine/state/last_seen.json` is intentionally **not** gitignored so scheduled GitHub Actions runs remember the last processed notice and SHA-256. It stores only PII-free metadata (`notice_id`, `slug`, `title`, `notice_category`, `create_at`, `detail_url`, `pdf_url`, `sha256`, `updated_at`, optional `semester`). Raw PDFs are always rejected inside the Git repo.

## Adding another department

Add a new entry under `departments` in `scripts/routine/config.json`:

```json
{
  "id": "swe",
  "department_id": 2,
  "name_patterns": ["Software Engineering", "SWE"],
  "categories": ["Academic", "Class Schedule"],
  "include_keywords": ["class routine", "class schedule", "routine", "time table"],
  "exclude_keywords": ["exam", "seat plan", "advising", "fees", "payment", "overlap", "course offer", "result"]
}
```

Find the numeric `department_id` from `https://webbackend.daffodilvarsity.edu.bd/api/v1/public/academic/department`. Pass `--unified` to `fetch_notice.py` if you want to scan the unified board instead of filtering by `department_id`.

## Unit tests

```sh
python3 -B -m unittest scripts/routine/test_pipeline.py
```
