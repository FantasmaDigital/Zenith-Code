"""
Detecta enlaces de redes sociales (Facebook, Instagram, TikTok, YouTube, X, etc.) en los mensajes del cliente
y verifica si pertenecen a las cuentas oficiales de la empresa (configuradas en SOCIAL_LINKS del panel).

Solo cuando el enlace es de una cuenta oficial la IA responde sobre la publicación; si es de otra cuenta,
declina con amabilidad. Los enlaces de publicación que no traen el usuario en la URL (instagram.com/p/...,
vm.tiktok.com/..., facebook.com/share/...) se resuelven siguiendo la redirección y leyendo los metadatos públicos.
"""
import logging
import re
import time
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

from config import settings

logger = logging.getLogger("asistente_operativo.social_links")

# dominio -> red
_PLATFORMS: Dict[str, str] = {
    "facebook.com": "facebook", "fb.com": "facebook", "fb.watch": "facebook", "fb.me": "facebook",
    "instagram.com": "instagram", "instagr.am": "instagram",
    "tiktok.com": "tiktok",
    "youtube.com": "youtube", "youtu.be": "youtube",
    "x.com": "x", "twitter.com": "x",
    "threads.net": "threads", "threads.com": "threads",
    "linkedin.com": "linkedin",
    "pinterest.com": "pinterest", "pin.it": "pinterest",
}
_PLATFORM_LABEL = {
    "facebook": "Facebook", "instagram": "Instagram", "tiktok": "TikTok", "youtube": "YouTube",
    "x": "X (Twitter)", "threads": "Threads", "linkedin": "LinkedIn", "pinterest": "Pinterest",
}
# Primeros segmentos de ruta que no son un nombre de cuenta
_NON_HANDLE = {
    "p", "reel", "reels", "tv", "stories", "share", "watch", "video", "videos", "posts", "photo", "photos",
    "permalink.php", "story.php", "profile.php", "groups", "events", "explore", "t", "v", "embed", "shorts",
    "status", "i", "hashtag", "intent", "home", "login", "in", "company", "pin", "vm", "vt",
}

_URL_RE = re.compile(r"(?:https?://)?(?:[\w-]+\.)*(?:%s)(?:/[^\s<>\"']*)?" % "|".join(
    re.escape(d) for d in sorted(_PLATFORMS, key=len, reverse=True)), re.IGNORECASE)

_RESOLVE_TIMEOUT = 4.0
_resolve_cache: Dict[str, Tuple[float, str]] = {}
_CACHE_TTL = 6 * 3600


def _platform_of(host: str) -> Optional[str]:
    host = (host or "").lower().split(":")[0]
    for domain, platform in _PLATFORMS.items():
        if host == domain or host.endswith("." + domain):
            return platform
    return None


def _normalize(url: str) -> str:
    url = url.strip().rstrip(".,;:!?)»”")
    return url if re.match(r"^https?://", url, re.I) else "https://" + url


def _handle_from_url(url: str) -> Optional[str]:
    """Nombre de cuenta que trae la URL, si lo trae (tiktok.com/@marca/video/1 -> marca)."""
    p = urlparse(_normalize(url))
    platform = _platform_of(p.netloc)
    segs = [s for s in p.path.split("/") if s]
    if not segs:
        return None
    if platform in ("youtube", "tiktok", "threads"):
        for s in segs:
            if s.startswith("@"):
                return s[1:].lower()
        if platform == "youtube" and segs[0] in ("c", "user", "channel") and len(segs) > 1:
            return segs[1].lower()
        return None
    if platform == "linkedin" and segs[0] in ("company", "in", "school") and len(segs) > 1:
        return segs[1].lower()
    first = segs[0].lstrip("@").lower()
    if first in _NON_HANDLE or first.endswith(".php"):
        return None
    return first


def extract_social_urls(text: str) -> List[str]:
    return [_normalize(m.group(0)) for m in _URL_RE.finditer(text or "")]


def official_accounts() -> List[Tuple[str, str]]:
    """[(red, cuenta)] a partir de SOCIAL_LINKS (un enlace por línea o separados por coma)."""
    raw = (getattr(settings, "SOCIAL_LINKS", None) or "").strip()
    accounts = []
    for item in re.split(r"[\s,;]+", raw):
        if not item:
            continue
        platform = _platform_of(urlparse(_normalize(item)).netloc)
        handle = _handle_from_url(item)
        if platform and handle:
            accounts.append((platform, handle))
    return accounts


def _resolve(url: str) -> str:
    """Sigue redirecciones y devuelve URL final + metadatos públicos (texto en minúsculas). Mejor esfuerzo."""
    cached = _resolve_cache.get(url)
    if cached and time.time() - cached[0] < _CACHE_TTL:
        return cached[1]
    text = ""
    try:
        import requests
        resp = requests.get(url, timeout=_RESOLVE_TIMEOUT, allow_redirects=True, stream=True, headers={
            "User-Agent": "Mozilla/5.0 (compatible; facebookexternalhit/1.1)",
            "Accept-Language": "es,en;q=0.8",
        })
        chunk = next(resp.iter_content(200_000), b"") if resp.ok else b""
        resp.close()
        html = chunk.decode("utf-8", errors="ignore")
        metas = re.findall(r'<(?:meta[^>]+(?:og:|twitter:|al:)[^>]+|link[^>]+canonical[^>]+)>', html, re.I)
        text = (resp.url + " " + " ".join(metas)).lower()
    except Exception as e:
        logger.debug(f"No se pudo resolver {url}: {e}")
    _resolve_cache[url] = (time.time(), text)
    return text


def classify(url: str, accounts: List[Tuple[str, str]]) -> str:
    """'official' | 'other' | 'unknown'"""
    platform = _platform_of(urlparse(url).netloc)
    own = [h for p, h in accounts if p == platform]
    if not own:
        return "other"
    handle = _handle_from_url(url)
    if handle:
        return "official" if handle in own else "other"
    resolved = _resolve(url)
    if not resolved:
        return "unknown"
    final_handle = _handle_from_url(resolved.split(" ", 1)[0])
    if final_handle:
        return "official" if final_handle in own else "other"
    if any(re.search(r"(?<![\w.])@?%s(?![\w.])" % re.escape(h), resolved) for h in own):
        return "official"
    return "unknown"


def social_context_note(user_message: str) -> str:
    """Nota para la IA cuando el cliente comparte una publicación de redes. Vacío si no hay enlaces."""
    urls = extract_social_urls(user_message)
    if not urls:
        return ""
    accounts = official_accounts()
    company = (getattr(settings, "COMPANY_NAME", None) or "la empresa").strip()
    notes = []
    for url in urls[:3]:
        platform = _PLATFORM_LABEL.get(_platform_of(urlparse(url).netloc) or "", "redes sociales")
        verdict = classify(url, accounts) if accounts else "unconfigured"
        if verdict == "official":
            notes.append(
                f"El cliente compartió una publicación de {platform} de las cuentas OFICIALES de {company}. "
                "Atiéndelo con gusto: no puedes ver la publicación, así que si no queda claro qué producto, "
                "promoción o servicio le interesa, pregúntaselo y respóndele con los datos del negocio."
            )
        elif verdict == "other":
            notes.append(
                f"El cliente compartió un enlace de {platform} que NO pertenece a las cuentas oficiales de {company}. "
                "No comentes ni opines sobre ese contenido; dile con amabilidad que solo puedes ayudarle con "
                f"publicaciones y productos de {company} y pregúntale en qué le puedes ayudar."
            )
        else:
            notes.append(
                f"El cliente compartió un enlace de {platform} que no se pudo verificar como de {company}. "
                "No asumas su contenido ni opines sobre él; pregúntale qué producto o servicio de "
                f"{company} vio en esa publicación para ayudarle."
            )
    return "[ENLACE DE REDES, no lo menciones: " + " ".join(notes) + "]"
