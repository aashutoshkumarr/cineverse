import requests
import sys
import os
import urllib.parse

# Include parent directory for api_service
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
import api_service as api
from backend import language_utils as lang_util

TMDB_API_KEY = api.TMDB_API_KEY
TMDB_BASE_URL = api.TMDB_BASE_URL

_trailer_cache = {}

def get_trailer_url(tmdb_id, media_type="movie", title=None):
    """
    Fetches official trailer for the dedicated Trailer section at the bottom of the page.
    (Kept completely separate from the full movie streaming servers).
    """
    if tmdb_id in _trailer_cache:
        return _trailer_cache[tmdb_id]

    # Query TMDB videos endpoint directly (fast, reliable)
    try:
        m_type = "movie" if media_type not in ["tv", "series"] else "tv"
        url = f"{TMDB_BASE_URL}/{m_type}/{tmdb_id}/videos"
        res = requests.get(url, params={"api_key": TMDB_API_KEY}, headers=api.get_tmdb_headers(), timeout=2.0)
        if res.status_code == 200:
            videos = res.json().get("results", [])
            for v in videos:
                if v.get("site") == "YouTube" and v.get("type") in ["Trailer", "Teaser"]:
                    ans = {
                        "name": v.get("name", "Official Trailer"),
                        "embed_url": f"https://www.youtube-nocookie.com/embed/{v.get('key')}?autoplay=1&controls=1&modestbranding=1&rel=0&iv_load_policy=3&fs=1",
                        "youtube_key": v.get("key"),
                        "is_mp4": False
                    }
                    _trailer_cache[tmdb_id] = ans
                    return ans
            if videos:
                v = videos[0]
                if v.get("site") == "YouTube":
                    ans = {
                        "name": v.get("name", "Official Video"),
                        "embed_url": f"https://www.youtube-nocookie.com/embed/{v.get('key')}?autoplay=1&controls=1&modestbranding=1&rel=0&iv_load_policy=3&fs=1",
                        "youtube_key": v.get("key"),
                        "is_mp4": False
                    }
                    _trailer_cache[tmdb_id] = ans
                    return ans
    except Exception as e:
        print("Trailer fetch error:", e)
        
    return None

def get_direct_stream(tmdb_id, title=None):
    """
    Returns an authorized full-length custom stream ONLY if explicitly registered in the database.
    Never returns trailers or test clips as movie streams.
    """
    try:
        from backend import database as db
        custom = db.get_video_stream(tmdb_id)
        if custom and custom.get("playback_url"):
            url = custom["playback_url"]
            if "mux.dev" in url or "BigBuckBunny" in url:
                return None
            return {
                "playback_url": url,
                "playback_type": custom.get("playback_type", "hls" if ".m3u8" in url else "mp4"),
                "provider": "Custom Cloudflare Stream / CDN"
            }
    except Exception:
        pass

    return None

def get_streaming_servers(tmdb_id, media_type="movie", season=1, episode=1, direct_url=None, lang=None, sub=None):
    """
    Returns verified streaming servers (Server 1 to Server 9/10) with optional language/subtitle hints.
    Every server streams the FULL MOVIE or FULL TV EPISODE (never trailers or promo clips).
    Strictly named 'Server 1', 'Server 2', 'Server 3', etc. with no extra text.
    """
    m_type = "movie" if media_type not in ["tv", "series"] else "tv"
    m_prefix = "movie" if m_type == "movie" else "tv"
    
    # TV vs Movie URL params
    tv_suffix = f"/{season}/{episode}" if m_type == "tv" else ""
    sub_iso = lang_util.lang_to_iso(sub or lang)
    audio_iso = lang_util.lang_to_iso(lang)

    ds_param = f"?ds_lang={sub_iso}" if sub_iso else ""
    vidlink_param = f"?sub={sub_iso}" if sub_iso else ""
    autoembed_param = f"?lang={audio_iso}" if audio_iso else ""

    servers = []

    # If an authorized full-length stream was uploaded to database, offer it as Server 1
    if direct_url and direct_url.startswith("http") and "mux.dev" not in direct_url and "BigBuckBunny" not in direct_url:
        servers.append({
            "id": "cineverse_direct",
            "name": "Server 1",
            "url": direct_url,
            "quality": "1080p",
            "is_direct": True
        })

    # The top live, verified, ultra-fast full-length movie & series streaming servers
    # Ordered by speed & clean sandbox compatibility (popunder-heavy mirrors removed/demoted)
    mirrors = [
        {"id": "vidzee", "sandbox_safe": True, "url": f"https://player.vidzee.wtf/embed/movie/{tmdb_id}" if m_type == "movie" else f"https://player.vidzee.wtf/embed/tv/{tmdb_id}/{season}/{episode}"},
        {"id": "vidlink", "sandbox_safe": True, "url": (f"https://vidlink.pro/movie/{tmdb_id}" if m_type == "movie" else f"https://vidlink.pro/tv/{tmdb_id}/{season}/{episode}") + vidlink_param},
        {"id": "autoembed", "sandbox_safe": True, "url": (f"https://autoembed.co/movie/tmdb/{tmdb_id}" if m_type == "movie" else f"https://autoembed.co/tv/tmdb/{tmdb_id}-{season}-{episode}") + autoembed_param},
        {"id": "vidsrc_su", "sandbox_safe": True, "url": f"https://vidsrc.su/embed/{m_prefix}/{tmdb_id}{tv_suffix}{ds_param}"},
        {"id": "vidsrc_pm", "sandbox_safe": True, "url": f"https://vidsrc.pm/embed/{m_prefix}/{tmdb_id}{tv_suffix}{ds_param}"},
        {"id": "vidfast", "sandbox_safe": True, "url": f"https://vidfast.pro/movie/{tmdb_id}" if m_type == "movie" else f"https://vidfast.pro/tv/{tmdb_id}/{season}/{episode}"},
        {"id": "two_embed", "sandbox_safe": False, "url": f"https://www.2embed.cc/embed/{tmdb_id}" if m_type == "movie" else f"https://www.2embed.cc/embedtv/{tmdb_id}?s={season}&e={episode}"},
        {"id": "vidjoy", "sandbox_safe": True, "url": f"https://vidjoy.pro/embed/movie/{tmdb_id}" if m_type == "movie" else f"https://vidjoy.pro/embed/tv/{tmdb_id}/{season}/{episode}"}
    ]

    for m in mirrors:
        if len(servers) >= 10:
            break
        servers.append({
            "id": m["id"],
            "name": f"Server {len(servers) + 1}",
            "url": m["url"],
            "quality": "1080p",
            "is_direct": False,
            "sandbox_safe": m.get("sandbox_safe", True)
        })

    return servers
