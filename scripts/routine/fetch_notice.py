#!/usr/bin/env python3
"""Fetch DIU class routine notices via the public noticeboard API.

The public page at https://daffodilvarsity.edu.bd/noticeboard is a Next.js
client-rendered shell that loads notices from:

  List:   GET https://webbackend.daffodilvarsity.edu.bd/api/v1/public/notice
              ?per_page=10&page=<n>[&department_id=<id>]
  Detail: GET https://webbackend.daffodilvarsity.edu.bd/api/v1/public/notice/<slug>

PDFs are downloaded only to a temporary directory outside this Git repository,
hashed with SHA-256, and compared against scripts/routine/state/last_seen.json.
Non-PDF or missing attachments are recorded as warnings in the QA report without failing.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_CONFIG_PATH = Path(__file__).resolve().parent / "config.json"

NON_PDF_EXTENSIONS = (
    ".xlsx",
    ".xls",
    ".csv",
    ".docx",
    ".doc",
    ".pptx",
    ".ppt",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".gif",
    ".zip",
    ".rar",
)

CLOUD_FILE_HOSTS = (
    "drive.google.com",
    "docs.google.com",
    "sheets.google.com",
    "onedrive.live.com",
    "1drv.ms",
    "dropbox.com",
)

IGNORED_LINK_HOSTS = (
    "forms.gle",
)


class _HrefExtractor(HTMLParser):
    """Extracts http(s) href values from notice article_content HTML."""

    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() != "a":
            return
        for name, value in attrs:
            if name.lower() == "href" and value:
                cleaned = value.strip()
                if cleaned.lower().startswith(("http://", "https://")):
                    self.links.append(cleaned)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def normalize_text(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").strip().lower())


def is_safe_http_url(url: str) -> bool:
    parsed = urllib.parse.urlparse(url)
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def is_inside_dir(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def ensure_outside_repo(directory: Path) -> Path:
    resolved = directory.resolve()
    if is_inside_dir(resolved, REPO_ROOT):
        raise ValueError(
            f"Download directory must be outside the Git repository: {resolved}"
        )
    resolved.mkdir(parents=True, exist_ok=True)
    return resolved


def fetch_json(url: str, *, timeout: int, user_agent: str) -> dict[str, Any]:
    if not is_safe_http_url(url):
        raise ValueError(f"Refusing to fetch non-HTTP URL: {url}")
    req = urllib.request.Request(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": user_agent,
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"Unexpected JSON root type from {url}: {type(data).__name__}")
    return data


def download_file(
    url: str,
    dest_path: Path,
    *,
    timeout: int,
    user_agent: str,
) -> tuple[str, str, int]:
    """Downloads URL to dest_path, returning (sha256, content_type, byte_count)."""
    if not is_safe_http_url(url):
        raise ValueError(f"Refusing to download non-HTTP URL: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": user_agent})
    hasher = hashlib.sha256()
    size = 0
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        content_type = (resp.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
        with dest_path.open("wb") as handle:
            while True:
                chunk = resp.read(65536)
                if not chunk:
                    break
                handle.write(chunk)
                hasher.update(chunk)
                size += len(chunk)
    return hasher.hexdigest(), content_type, size


def has_pdf_magic(path: Path) -> bool:
    try:
        with path.open("rb") as handle:
            return handle.read(5) == b"%PDF-"
    except OSError:
        return False


def matches_department(department: str, patterns: list[str]) -> bool:
    normalized = normalize_text(department)
    if not normalized:
        return False
    for pattern in patterns:
        pat = normalize_text(pattern)
        if not pat:
            continue
        if len(pat) <= 5 and pat.isalnum():
            if re.search(rf"\b{re.escape(pat)}\b", normalized):
                return True
        elif pat in normalized:
            return True
    return False


def matches_category(category: str, allowed_categories: list[str]) -> bool:
    normalized = normalize_text(category)
    if not normalized:
        return False
    return normalized in {normalize_text(c) for c in allowed_categories if normalize_text(c)}


def matches_title(
    title: str,
    include_keywords: list[str],
    exclude_keywords: list[str],
) -> tuple[bool, str]:
    normalized = normalize_text(title)
    if not normalized:
        return False, "empty title"
    for keyword in exclude_keywords:
        kw = normalize_text(keyword)
        if kw and kw in normalized:
            return False, f"excluded keyword: {keyword}"
    for keyword in include_keywords:
        kw = normalize_text(keyword)
        if kw and kw in normalized:
            return True, f"included keyword: {keyword}"
    return False, "no include keyword matched"


def classify_url(url: str) -> str:
    """Returns 'pdf', 'non_pdf', 'ignored', or 'unknown'."""
    parsed = urllib.parse.urlparse(url)
    host = parsed.netloc.lower()
    path = urllib.parse.unquote(parsed.path).lower()

    if any(host == h or host.endswith("." + h) for h in IGNORED_LINK_HOSTS):
        return "ignored"
    if path.endswith(".pdf"):
        return "pdf"
    if any(path.endswith(ext) for ext in NON_PDF_EXTENSIONS):
        return "non_pdf"
    if any(host == h or host.endswith("." + h) for h in CLOUD_FILE_HOSTS):
        return "non_pdf"
    return "unknown"


def extract_attachments(
    notice_files: list[dict[str, Any]] | None,
    article_content: str | None,
) -> tuple[list[dict[str, str]], list[dict[str, str]], list[str]]:
    """Splits notice attachments into (pdf_candidates, non_pdf_links, ignored_links)."""
    pdfs: list[dict[str, str]] = []
    non_pdfs: list[dict[str, str]] = []
    ignored: list[str] = []
    seen_urls: set[str] = set()

    for item in notice_files or []:
        if not isinstance(item, dict):
            continue
        url = str(item.get("file_name") or "").strip()
        title = str(item.get("file_title") or "").strip()
        if not url or url in seen_urls:
            continue
        seen_urls.add(url)
        kind = classify_url(url)
        if kind == "pdf":
            pdfs.append({"url": url, "title": title, "source": "noticeFiles"})
        elif kind == "ignored":
            ignored.append(url)
        else:
            non_pdfs.append({"url": url, "title": title, "source": "noticeFiles", "kind": kind})

    if article_content:
        parser = _HrefExtractor()
        parser.feed(article_content)
        for url in parser.links:
            if url in seen_urls:
                continue
            seen_urls.add(url)
            kind = classify_url(url)
            if kind == "pdf":
                pdfs.append({"url": url, "title": "", "source": "article_content"})
            elif kind == "non_pdf":
                non_pdfs.append({"url": url, "title": "", "source": "article_content", "kind": kind})
            elif kind == "ignored":
                ignored.append(url)

    return pdfs, non_pdfs, ignored


def load_state(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {"departments": {}}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("departments"), dict):
            return data
    except (OSError, json.JSONDecodeError):
        pass
    return {"departments": {}}


def save_state(path: Path, state: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def sanitize_filename(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "-", name).strip("-.")
    return cleaned or "routine.pdf"


def build_notice_list_url(
    api_base_url: str,
    *,
    per_page: int,
    page: int,
    department_id: int | None,
) -> str:
    params: dict[str, Any] = {"per_page": per_page, "page": page}
    if department_id is not None:
        params["department_id"] = department_id
    return f"{api_base_url.rstrip('/')}/notice?{urllib.parse.urlencode(params)}"


def resolve_department_id(
    dept: dict[str, Any],
    global_dept_id: Any = None,
    *,
    unified: bool = False,
) -> int | None:
    if unified:
        return None
    dept_filter_id = dept.get("department_id")
    if isinstance(dept_filter_id, int) and not isinstance(dept_filter_id, bool):
        return dept_filter_id
    if isinstance(global_dept_id, int) and not isinstance(global_dept_id, bool):
        return global_dept_id
    return None


def fetch_notice_pages(
    api_base_url: str,
    *,
    per_page: int,
    max_pages: int,
    department_id: int | None,
    timeout: int,
    user_agent: str,
) -> tuple[list[dict[str, Any]], int, dict[str, Any]]:
    notices: list[dict[str, Any]] = []
    pages_scanned = 0
    last_pagination: dict[str, Any] = {}
    seen_ids: set[Any] = set()

    for page in range(1, max_pages + 1):
        url = build_notice_list_url(
            api_base_url,
            per_page=per_page,
            page=page,
            department_id=department_id,
        )
        payload = fetch_json(url, timeout=timeout, user_agent=user_agent)
        pages_scanned += 1
        last_pagination = payload.get("pagination") or {}

        rows = payload.get("data")
        if not isinstance(rows, list) or len(rows) == 0:
            break

        for row in rows:
            if not isinstance(row, dict):
                continue
            nid = row.get("id")
            if nid is not None and nid in seen_ids:
                continue
            seen_ids.add(nid)
            notices.append(row)

        last_page = last_pagination.get("last_page")
        if isinstance(last_page, int) and page >= last_page:
            break

    return notices, pages_scanned, last_pagination


def fetch_notice_detail(
    api_base_url: str,
    slug: str,
    *,
    timeout: int,
    user_agent: str,
) -> dict[str, Any]:
    encoded_slug = urllib.parse.quote(slug, safe="")
    url = f"{api_base_url.rstrip('/')}/notice/{encoded_slug}"
    payload = fetch_json(url, timeout=timeout, user_agent=user_agent)
    data = payload.get("data")
    if not isinstance(data, dict):
        raise ValueError(f"Detail endpoint returned no data for slug '{slug}'.")
    return data


def process_department(
    dept: dict[str, Any],
    notices: list[dict[str, Any]],
    *,
    config: dict[str, Any],
    state: dict[str, Any],
    download_dir: Path,
    timeout: int,
    user_agent: str,
) -> dict[str, Any]:
    dept_id = str(dept["id"])
    api_base_url = str(config["api_base_url"]).rstrip("/")
    notice_board_url = str(config["notice_board_url"]).rstrip("/")
    name_patterns = list(dept.get("name_patterns") or [])
    categories = list(dept.get("categories") or [])
    include_keywords = list(dept.get("include_keywords") or [])
    exclude_keywords = list(dept.get("exclude_keywords") or [])

    warnings: list[str] = []
    matched: list[dict[str, Any]] = []

    for row in notices:
        dept_name = str(row.get("department") or "")
        category = str(row.get("notice_category") or "")
        title = str(row.get("title") or "")
        if not matches_department(dept_name, name_patterns):
            continue
        if not matches_category(category, categories):
            continue
        ok, reason = matches_title(title, include_keywords, exclude_keywords)
        if not ok:
            continue
        matched.append({**row, "_match_reason": reason})

    # Sort newest first by numeric notice ID when available.
    matched.sort(key=lambda r: int(r["id"]) if str(r.get("id", "")).isdigit() else -1, reverse=True)

    result: dict[str, Any] = {
        "department": dept_id,
        "matched_count": len(matched),
        "status": "no_matching_notice",
        "latest_notice": None,
        "matched_notices": [],
        "warnings": warnings,
    }

    if not matched:
        return result

    prev_entry = state.get("departments", {}).get(dept_id) or {}
    prev_sha = prev_entry.get("sha256")

    for index, row in enumerate(matched):
        slug = str(row.get("slug") or "").strip()
        detail_url = f"{notice_board_url}/{urllib.parse.quote(slug, safe='')}" if slug else ""
        notice_files = row.get("noticeFiles") if isinstance(row.get("noticeFiles"), list) else []
        article_content = ""
        detail_error: str | None = None

        if slug:
            try:
                detail = fetch_notice_detail(
                    api_base_url,
                    slug,
                    timeout=timeout,
                    user_agent=user_agent,
                )
                if isinstance(detail.get("noticeFiles"), list):
                    notice_files = detail["noticeFiles"]
                article_content = str(detail.get("article_content") or "")
            except (urllib.error.URLError, ValueError, json.JSONDecodeError, OSError) as exc:
                detail_error = f"Could not fetch detail page for notice {row.get('id')}: {exc}"
                warnings.append(detail_error)
        else:
            warnings.append(f"Notice {row.get('id')} has no slug; could not follow detail page.")

        pdfs, non_pdfs, ignored = extract_attachments(notice_files, article_content)
        summary: dict[str, Any] = {
            "id": row.get("id"),
            "title": row.get("title"),
            "slug": slug,
            "department": row.get("department"),
            "notice_category": row.get("notice_category"),
            "create_at": row.get("create_at"),
            "detail_url": detail_url,
            "match_reason": row.get("_match_reason"),
            "pdf_candidates": pdfs,
            "non_pdf_attachments": non_pdfs,
            "ignored_links": ignored,
            "detail_error": detail_error,
            "status": "pending",
        }

        if index == 0:
            if pdfs:
                pdf_url = pdfs[0]["url"]
                raw_name = Path(urllib.parse.unquote(urllib.parse.urlparse(pdf_url).path)).name
                dest_path = download_dir / f"{dept_id}-{row.get('id') or 'notice'}-{sanitize_filename(raw_name)}"
                try:
                    sha256, content_type, byte_count = download_file(
                        pdf_url,
                        dest_path,
                        timeout=timeout,
                        user_agent=user_agent,
                    )
                    if not has_pdf_magic(dest_path) and "pdf" not in content_type:
                        dest_path.unlink(missing_ok=True)
                        summary["status"] = "non_pdf_attachment"
                        msg = (
                            f"Attachment for notice {row.get('id')} ({row.get('title')}) "
                            f"was not a valid PDF (Content-Type: {content_type or 'unknown'}): {pdf_url}"
                        )
                        warnings.append(msg)
                    else:
                        changed = prev_sha != sha256
                        summary["status"] = "new_or_updated" if changed else "unchanged"
                        summary["downloaded_pdf"] = str(dest_path)
                        summary["pdf_url"] = pdf_url
                        summary["sha256"] = sha256
                        summary["content_type"] = content_type
                        summary["bytes"] = byte_count
                        summary["previous_sha256"] = prev_sha
                        if len(pdfs) > 1:
                            warnings.append(
                                f"Notice {row.get('id')} lists {len(pdfs)} PDFs; downloaded the first one: {pdf_url}"
                            )
                except (urllib.error.URLError, ValueError, OSError) as exc:
                    dest_path.unlink(missing_ok=True)
                    summary["status"] = "download_failed"
                    warnings.append(f"Failed to download PDF for notice {row.get('id')}: {exc}")
            elif non_pdfs:
                summary["status"] = "non_pdf_attachment"
                urls = ", ".join(item["url"] for item in non_pdfs)
                warnings.append(
                    f"Matching routine notice {row.get('id')} ({row.get('title')}) uses non-PDF attachment(s): {urls}"
                )
            else:
                summary["status"] = "no_pdf_found"
                warnings.append(
                    f"Matching routine notice {row.get('id')} ({row.get('title')}) has no downloadable PDF attachment."
                )

            result["status"] = summary["status"]
            result["latest_notice"] = summary
        else:
            if pdfs:
                summary["status"] = "older_pdf_skipped"
            elif non_pdfs:
                summary["status"] = "older_non_pdf"
            else:
                summary["status"] = "older_no_pdf"

        result["matched_notices"].append(summary)

    return result


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Fetch DIU class routine notices.")
    parser.add_argument(
        "--config",
        type=Path,
        default=DEFAULT_CONFIG_PATH,
        help="Path to config.json (default: scripts/routine/config.json).",
    )
    parser.add_argument(
        "--download-dir",
        type=Path,
        default=Path(tempfile.gettempdir()) / "opendiu-routine-downloads",
        help="Temporary directory outside Git for downloaded PDFs.",
    )
    parser.add_argument(
        "--state-file",
        type=Path,
        default=None,
        help="Override path to last_seen.json (default from config.json).",
    )
    parser.add_argument(
        "--report-file",
        type=Path,
        default=None,
        help="Where to write the QA report JSON (default: <download-dir>/qa_report.json).",
    )
    parser.add_argument(
        "--max-pages",
        type=int,
        default=None,
        help="Override max_pages from config.json.",
    )
    parser.add_argument(
        "--department",
        type=str,
        default=None,
        help="Run only one department id from config.json (e.g. 'cse').",
    )
    parser.add_argument(
        "--use-dept-filter",
        action="store_true",
        help="Compatibility flag (no-op): department_id filtering is enabled by default when configured.",
    )
    parser.add_argument(
        "--unified",
        action="store_true",
        help="Force scanning the unified multi-department notice board without department_id filtering.",
    )
    parser.add_argument(
        "--no-state-update",
        "--no-write-state",
        dest="no_state_update",
        action="store_true",
        help="Do not update last_seen.json after checking (defer until parse/extract/QA succeed).",
    )
    parser.add_argument(
        "--write-state-from",
        type=Path,
        default=None,
        help="Write last_seen.json from an existing fetch QA report JSON without re-fetching.",
    )
    parser.add_argument(
        "--semester",
        type=str,
        default=None,
        help="Optional semester label to record when using --write-state-from.",
    )
    return parser.parse_args(argv)


def write_state_from_report(
    report_path: Path,
    state_path: Path,
    *,
    semester: str | None = None,
) -> int:
    report = json.loads(report_path.read_text(encoding="utf-8"))
    state = load_state(state_path)
    updated = 0
    checked_at = str(report.get("checked_at") or utc_now_iso())

    for dept_result in report.get("departments") or []:
        if not isinstance(dept_result, dict):
            continue
        dept_id = str(dept_result.get("department") or "").strip()
        latest = dept_result.get("latest_notice")
        if (
            not dept_id
            or not isinstance(latest, dict)
            or latest.get("status") not in ("new_or_updated", "unchanged")
            or not latest.get("sha256")
        ):
            continue
        entry: dict[str, Any] = {
            "notice_id": latest.get("id"),
            "slug": latest.get("slug"),
            "title": latest.get("title"),
            "notice_category": latest.get("notice_category"),
            "create_at": latest.get("create_at"),
            "detail_url": latest.get("detail_url"),
            "pdf_url": latest.get("pdf_url"),
            "sha256": latest.get("sha256"),
            "updated_at": checked_at,
        }
        if semester:
            entry["semester"] = semester.strip()
        state.setdefault("departments", {})[dept_id] = entry
        updated += 1

    if updated > 0:
        save_state(state_path, state)
    print(f"Updated {updated} department state entry/entries in: {state_path}")
    return 0


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    config = json.loads(args.config.read_text(encoding="utf-8"))

    state_path = args.state_file or (
        REPO_ROOT / str(config.get("state_path", "scripts/routine/state/last_seen.json"))
    )
    if args.write_state_from is not None:
        return write_state_from_report(args.write_state_from, state_path, semester=args.semester)

    download_dir = ensure_outside_repo(args.download_dir)
    report_path = args.report_file or (download_dir / "qa_report.json")

    api_base_url = str(config["api_base_url"]).rstrip("/")
    notice_board_url = str(config["notice_board_url"]).rstrip("/")
    per_page = int(config.get("per_page", 10))
    max_pages = int(args.max_pages if args.max_pages is not None else config.get("max_pages", 5))
    timeout = int(config.get("request_timeout_seconds", 20))
    user_agent = str(config.get("user_agent") or "OpenDIU-Routine-Fetcher/1.0")
    global_dept_id = config.get("department_id")

    departments = list(config.get("departments") or [])
    if args.department:
        departments = [d for d in departments if normalize_text(d.get("id")) == normalize_text(args.department)]
        if not departments:
            print(f"Department '{args.department}' not found in {args.config}.", file=sys.stderr)
            return 1

    state = load_state(state_path)
    report: dict[str, Any] = {
        "checked_at": utc_now_iso(),
        "notice_board_url": notice_board_url,
        "api_base_url": api_base_url,
        "per_page": per_page,
        "max_pages": max_pages,
        "download_dir": str(download_dir),
        "state_file": str(state_path),
        "departments": [],
        "warnings": [],
    }

    try:
        shared_notices: list[dict[str, Any]] | None = None
        if args.unified:
            shared_notices, pages_scanned, pagination = fetch_notice_pages(
                api_base_url,
                per_page=per_page,
                max_pages=max_pages,
                department_id=None,
                timeout=timeout,
                user_agent=user_agent,
            )
            report["pages_scanned"] = pages_scanned
            report["notices_fetched"] = len(shared_notices)
            report["api_total"] = pagination.get("total")
    except (urllib.error.URLError, ValueError, json.JSONDecodeError, OSError) as exc:
        msg = f"Failed to fetch notice list from {api_base_url}: {exc}"
        report["warnings"].append(msg)
        report["status"] = "fetch_failed"
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(msg, file=sys.stderr)
        return 1

    state_dirty = False
    for dept in departments:
        dept_notices = shared_notices
        dept_pages = report.get("pages_scanned", 0)
        if not args.unified:
            dept_filter_id = resolve_department_id(dept, global_dept_id, unified=False)
            try:
                dept_notices, dept_pages, _ = fetch_notice_pages(
                    api_base_url,
                    per_page=per_page,
                    max_pages=max_pages,
                    department_id=dept_filter_id,
                    timeout=timeout,
                    user_agent=user_agent,
                )
            except (urllib.error.URLError, ValueError, json.JSONDecodeError, OSError) as exc:
                msg = f"Failed to fetch notices for department '{dept.get('id')}': {exc}"
                report["warnings"].append(msg)
                report["departments"].append(
                    {"department": dept.get("id"), "status": "fetch_failed", "warnings": [msg]}
                )
                continue

        dept_result = process_department(
            dept,
            dept_notices,
            config=config,
            state=state,
            download_dir=download_dir,
            timeout=timeout,
            user_agent=user_agent,
        )
        dept_result["pages_scanned"] = dept_pages
        report["departments"].append(dept_result)
        report["warnings"].extend(dept_result["warnings"])

        latest = dept_result.get("latest_notice")
        if (
            not args.no_state_update
            and latest
            and latest.get("status") in ("new_or_updated", "unchanged")
            and latest.get("sha256")
        ):
            state.setdefault("departments", {})[str(dept["id"])] = {
                "notice_id": latest.get("id"),
                "slug": latest.get("slug"),
                "title": latest.get("title"),
                "notice_category": latest.get("notice_category"),
                "create_at": latest.get("create_at"),
                "detail_url": latest.get("detail_url"),
                "pdf_url": latest.get("pdf_url"),
                "sha256": latest.get("sha256"),
                "checked_at": report["checked_at"],
            }
            state_dirty = True

    if state_dirty:
        save_state(state_path, state)

    report["status"] = "completed"
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print(f"QA report written to: {report_path}")
    for dept_result in report["departments"]:
        print(f"[{dept_result['department']}] status={dept_result['status']} matched={dept_result.get('matched_count', 0)}")
        latest = dept_result.get("latest_notice")
        if latest:
            print(f"  latest: #{latest.get('id')} [{latest.get('notice_category')}] {latest.get('title')}")
            if latest.get("sha256"):
                print(f"  sha256: {latest['sha256']}")
            if latest.get("downloaded_pdf"):
                print(f"  pdf:    {latest['downloaded_pdf']}")
        for warning in dept_result.get("warnings", []):
            print(f"  warning: {warning}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
