"""Multi-language audio & subtitle metadata utilities for Cineverse."""

LANGUAGE_ISO_MAP = {
    "English": "en",
    "Hindi": "hi",
    "Indonesian": "id",
    "Tamil": "ta",
    "Telugu": "te",
    "Malayalam": "ml",
    "Korean": "ko",
    "Japanese": "ja",
    "Chinese": "zh",
    "Spanish": "es",
    "Bengali": "bn",
    "French": "fr",
    "Arabic": "ar",
}

DEFAULT_SUBTITLES = [
    "English",
    "Hindi",
    "Indonesian",
    "Spanish",
    "Korean",
    "Japanese",
    "Chinese",
    "Arabic",
    "French",
]


def lang_to_iso(lang_name):
    """Maps a human-readable language name to an ISO-639-1 code."""
    if not lang_name or str(lang_name).strip().lower() in ("all", "off", "none", "original"):
        return None
    cleaned = str(lang_name).strip()
    if cleaned in LANGUAGE_ISO_MAP:
        return LANGUAGE_ISO_MAP[cleaned]
    for name, iso in LANGUAGE_ISO_MAP.items():
        if name.lower() == cleaned.lower():
            return iso
    if len(cleaned) == 2:
        return cleaned.lower()
    return None


def _dedupe_langs(lang_list):
    seen = set()
    out = []
    for l in lang_list:
        if not l:
            continue
        norm = str(l).strip()
        if not norm:
            continue
        key = norm.lower()
        if key not in seen:
            seen.add(key)
            out.append(norm)
    return out


def get_available_languages(item):
    """Returns deduplicated multi-audio/dubbed language list for a catalog or TMDB item."""
    existing = item.get("languages") or ([item.get("language")] if item.get("language") else [])
    country = str(item.get("country", "")).strip()
    category = str(item.get("category", "")).strip()

    if country in ("India",) or category in ("Hindi", "Telugu", "Tamil", "Malayalam"):
        extras = ["Hindi", "English", "Tamil", "Telugu", "Indonesian"]
    elif country == "Korea" or category == "K-Drama":
        extras = ["Korean", "Hindi", "English", "Indonesian"]
    elif country == "Japan" or category == "Anime":
        extras = ["Japanese", "Hindi", "English", "Indonesian"]
    elif country == "China" or category == "C-Drama":
        extras = ["Chinese", "English", "Hindi", "Indonesian"]
    elif country == "Bangladesh":
        extras = ["Bengali", "Hindi", "English"]
    else:
        # Global / Hollywood / Western titles: English, Indonesian, Hindi + regional dubs
        extras = ["English", "Indonesian", "Hindi", "Spanish", "Tamil", "Telugu"]

    return _dedupe_langs(list(existing) + extras)


def enrich_item_languages(item):
    """Returns a shallow copy of item enriched with deduplicated multi-audio & subtitle metadata."""
    if not item:
        return item
    enriched = dict(item)
    langs = get_available_languages(enriched)
    enriched["languages"] = langs
    enriched["language"] = enriched.get("language") or (langs[0] if langs else "English")
    enriched["subtitles"] = list(DEFAULT_SUBTITLES)
    enriched["subtitle_count"] = len(DEFAULT_SUBTITLES)
    return enriched
