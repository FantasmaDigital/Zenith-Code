"""
Detecta enlaces de redes sociales (Facebook, Instagram, TikTok, YouTube, X, etc.) en los mensajes del cliente
y verifica si pertenecen a las cuentas oficiales de la empresa (configuradas en SOCIAL_LINKS del panel).

Solo cuando el enlace es de una cuenta oficial la IA responde sobre la publicación; si es de otra cuenta,
declina con amabilidad. Los enlaces de publicación que no traen el usuario en la URL (instagram.com/p/...,
vm.tiktok.com/..., facebook.com/share/...) se resuelven siguiendo la redirección y leyendo los metadatos públicos.
"""
import html as _html
import logging
import re
import time
from typing import Dict, List, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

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
_resolve_cache: Dict[str, Tuple[float, Dict[str, str]]] = {}
_preview_hints: Dict[str, Tuple[float, Dict[str, str]]] = {}  # vista previa que trae WhatsApp, por URL
_image_cache: Dict[str, Tuple[float, Optional[Tuple[bytes, str]]]] = {}
_MAX_IMAGE_BYTES = 3_000_000
_TOTAL_BUDGET = 6.0  # segundos máximos analizando enlaces antes de responder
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
    if platform == "facebook":
        # Páginas sin nombre de usuario: profile.php?id=N, story.php?...&id=N, /people/Nombre/N, /N/posts/...
        page_id = parse_qs(p.query).get("id", [""])[0]
        if segs[0].lower() in ("profile.php", "story.php", "permalink.php") and page_id.isdigit():
            return page_id
        if segs[0].lower() == "people" and len(segs) > 2 and segs[2].isdigit():
            return segs[2]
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


def _meta(html: str, *names: str) -> str:
    """Contenido de la primera etiqueta <meta property|name="..."> encontrada (og:title, twitter:image...)."""
    for name in names:
        for tag in re.findall(r"<meta\b[^>]*>", html, re.I):
            if re.search(r'(?:property|name)\s*=\s*["\']%s["\']' % re.escape(name), tag, re.I):
                m = re.search(r'content\s*=\s*("([^"]*)"|\'([^\']*)\')', tag, re.I | re.S)
                if m:
                    value = _html.unescape(m.group(2) if m.group(2) is not None else m.group(3)).strip()
                    if value:
                        return value
    return ""


def _is_login_wall(url: str) -> bool:
    path = urlparse(url or "").path.lower()
    return path.startswith(("/login", "/accounts/login", "/checkpoint")) or "/login.php" in path


def _fetch(url: str) -> Dict[str, str]:
    """Sigue redirecciones (share/p, vm.tiktok...) y lee los metadatos públicos Open Graph. Mejor esfuerzo."""
    import requests
    resp = requests.get(url, timeout=_RESOLVE_TIMEOUT, allow_redirects=True, stream=True, headers={
        "User-Agent": "Mozilla/5.0 (compatible; facebookexternalhit/1.1)",
        "Accept-Language": "es,en;q=0.8",
    })
    try:
        chunk = next(resp.iter_content(400_000), b"") if resp.ok else b""
        final_url = resp.url or url
    finally:
        resp.close()
    html = chunk.decode("utf-8", errors="ignore")
    metas = re.findall(r'<(?:meta[^>]+(?:og:|twitter:|al:)[^>]+|link[^>]+canonical[^>]+)>', html, re.I)
    canonical = _meta(html, "og:url")
    if _is_login_wall(final_url):
        # La red pide iniciar sesión: no hay contenido real. Se conserva la URL de destino ('next') para
        # reconocer la cuenta, pero sin título ni texto (serían los del formulario de login).
        nxt = parse_qs(urlparse(final_url).query).get("next", [""])[0]
        return {"final_url": nxt or final_url, "canonical": "", "title": "", "description": "", "image": "",
                "raw": unquote(nxt).lower(), "login_wall": "1"}
    return {
        "final_url": final_url,
        "canonical": canonical,
        "title": _meta(html, "og:title", "twitter:title")[:300],
        "description": _meta(html, "og:description", "twitter:description", "description")[:1500],
        "image": _meta(html, "og:image", "og:image:secure_url", "twitter:image"),
        "raw": (final_url + " " + canonical + " " + " ".join(metas)).lower(),
    }


def preview(url: str) -> Dict[str, str]:
    """Datos públicos de la publicación ({} si no se pudo leer). Con caché: cada enlace se pide una sola vez."""
    cached = _resolve_cache.get(url)
    if cached and time.time() - cached[0] < _CACHE_TTL:
        return cached[1]
    data: Dict[str, str] = {}
    try:
        data = _fetch(url)
    except Exception as e:
        logger.debug(f"No se pudo resolver {url}: {e}")
    _resolve_cache[url] = (time.time(), data)
    if len(_resolve_cache) > 500:
        for key in sorted(_resolve_cache, key=lambda k: _resolve_cache[k][0])[:100]:
            _resolve_cache.pop(key, None)
    return data


def remember_link_preview(message: str, title: str, description: str) -> None:
    """Guarda la vista previa (título y texto) que WhatsApp generó para el enlace del mensaje. Sirve de respaldo
    cuando la red social no deja leer la publicación desde el servidor."""
    title, description = (title or "").strip()[:300], (description or "").strip()[:1500]
    if not (title or description):
        return
    for url in extract_social_urls(message)[:1]:
        _preview_hints[url] = (time.time(), {"title": title, "description": description})
    if len(_preview_hints) > 500:
        for key in sorted(_preview_hints, key=lambda k: _preview_hints[k][0])[:100]:
            _preview_hints.pop(key, None)


def _post_data(url: str) -> Dict[str, str]:
    """Datos de la publicación: lo leído de la red y, donde falte, la vista previa de WhatsApp."""
    data = dict(preview(url))
    hint = _preview_hints.get(url)
    if hint and time.time() - hint[0] < _CACHE_TTL:
        for key in ("title", "description"):
            if not data.get(key):
                data[key] = hint[1][key]
    return data


def _resolve(url: str) -> str:
    """URL final + metadatos públicos en minúsculas (para reconocer la cuenta). Vacío si no se pudo leer."""
    return preview(url).get("raw", "")


def post_image(url: str) -> Optional[Tuple[bytes, str]]:
    """Imagen (og:image) de la publicación como (bytes, mime). Con caché, tiempo límite y tamaño máximo."""
    image_url = preview(url).get("image")
    if not image_url or not image_url.lower().startswith("http"):
        return None
    cached = _image_cache.get(image_url)
    if cached and time.time() - cached[0] < _CACHE_TTL:
        return cached[1]
    result = None
    try:
        import requests
        resp = requests.get(image_url, timeout=_RESOLVE_TIMEOUT, stream=True,
                            headers={"User-Agent": "Mozilla/5.0 (compatible; facebookexternalhit/1.1)"})
        try:
            mime = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if resp.ok and mime.startswith("image/"):
                data = b""
                for part in resp.iter_content(64_000):
                    data += part
                    if len(data) > _MAX_IMAGE_BYTES:
                        data = b""
                        break
                if data:
                    result = (data, mime)
        finally:
            resp.close()
    except Exception as e:
        logger.debug(f"No se pudo descargar la imagen de {url}: {e}")
    _image_cache[image_url] = (time.time(), result)
    if len(_image_cache) > 100:
        for key in sorted(_image_cache, key=lambda k: _image_cache[k][0])[:30]:
            _image_cache.pop(key, None)
    return result


def _norm_name(text: str) -> str:
    import unicodedata
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]", "", text)


def _is_company_name(title: str) -> bool:
    """El título Open Graph de Facebook/Instagram es el nombre de la página ('Perfumes Lux' o 'Perfumes Lux
    (@perfumeslux)'): si coincide con el nombre de la empresa, la publicación es suya."""
    company = _norm_name(getattr(settings, "COMPANY_NAME", None) or "")
    if len(company) < 4:
        return False
    title = re.split(r"\s*[(|•·]|\s[-–]\s", title or "", maxsplit=1)[0]
    return _norm_name(title) == company


def classify(url: str, accounts: List[Tuple[str, str]]) -> str:
    """'official' | 'other' | 'unknown'"""
    platform = _platform_of(urlparse(url).netloc)
    own = [h for p, h in accounts if p == platform]
    handle = _handle_from_url(url)
    if handle and own:
        return "official" if handle in own else "other"
    data = _post_data(url)
    if not data.get("raw"):
        if platform in ("facebook", "instagram") and _is_company_name(data.get("title", "")):
            return "official"
        return "unknown" if own else "other"
    # Cuenta según la URL final y la canónica (og:url): /marca/posts/1, story.php?id=N, /N/posts/...
    final_handles = {h for h in (_handle_from_url(data.get("final_url", "")),
                                 _handle_from_url(data.get("canonical", ""))) if h}
    if own and final_handles & set(own):
        return "official"
    if own and any(re.search(r"(?<![\w.])@?%s(?![\w.])" % re.escape(h), data["raw"]) for h in own):
        return "official"
    if platform in ("facebook", "instagram") and _is_company_name(data.get("title", "")):
        return "official"
    if final_handles or not own:
        return "other"
    return "unknown"


def _clip(text: str, limit: int) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= limit else text[:limit].rstrip() + "…"


def analyze_message(user_message: str) -> List[Dict[str, str]]:
    """[{url, platform, verdict, title, description, image}] de los enlaces de redes del mensaje (máx. 3).
    Los enlaces se leen en paralelo con un tiempo total límite: lo que no llegue a tiempo queda 'unknown'."""
    urls = list(dict.fromkeys(extract_social_urls(user_message)))[:3]
    if not urls:
        return []
    accounts = official_accounts()

    def work(url: str) -> Dict[str, str]:
        verdict = classify(url, accounts)
        data = _post_data(url) if verdict != "other" or not _handle_from_url(url) else {}
        return {"url": url, "platform": _platform_of(urlparse(url).netloc) or "", "verdict": verdict,
                "title": data.get("title", ""), "description": data.get("description", ""),
                "image": data.get("image", "")}

    from concurrent.futures import ThreadPoolExecutor, wait
    pool = ThreadPoolExecutor(max_workers=len(urls))
    futures = [pool.submit(work, u) for u in urls]
    wait(futures, timeout=_TOTAL_BUDGET)
    pool.shutdown(wait=False)  # lo que siga descargando termina en segundo plano y queda en caché
    results = []
    for url, fut in zip(urls, futures):
        if fut.done() and not fut.exception():
            results.append(fut.result())
        else:
            results.append({"url": url, "platform": _platform_of(urlparse(url).netloc) or "",
                            "verdict": "unknown", "title": "", "description": "", "image": ""})
    return results


def official_post_image(user_message: str) -> Optional[Tuple[bytes, str]]:
    """Imagen de la primera publicación OFICIAL del mensaje (ya leída y en caché), para pasarla al modelo."""
    for item in analyze_message(user_message):
        if item["verdict"] == "official" and item.get("image"):
            img = post_image(item["url"])
            if img:
                return img
    return None


def history_summary(user_message: str) -> str:
    """Resumen corto de la publicación oficial compartida, para guardarlo en el historial junto a la URL."""
    for item in analyze_message(user_message):
        if item["verdict"] == "official" and (item["title"] or item["description"]):
            platform = _PLATFORM_LABEL.get(item["platform"], "redes sociales")
            return f'[Publicación de {platform}: {_clip(item["title"], 80)} — {_clip(item["description"], 300)}]'
    return ""


def social_context_note(user_message: str) -> str:
    """Nota para la IA cuando el cliente comparte una publicación de redes. Vacío si no hay enlaces."""
    items = analyze_message(user_message)
    if not items:
        return ""
    company = (getattr(settings, "COMPANY_NAME", None) or "la empresa").strip()
    ask = ("Si con esto no queda claro, pídele con amabilidad el nombre del producto o una captura de la "
           "publicación. No inventes productos, precios ni detalles que no estén aquí o en la información del negocio.")
    notes = []
    for item in items:
        platform = _PLATFORM_LABEL.get(item["platform"], "redes sociales")
        content = ""
        if item["title"] or item["description"]:
            content = (f' Contenido de la publicación: título "{_clip(item["title"], 200)}"; '
                       f'texto "{_clip(item["description"], 900)}".')
        if item["verdict"] == "official":
            if content:
                notes.append(
                    f"El cliente compartió una publicación de {platform} de las cuentas OFICIALES de {company}.{content}"
                    + (" La imagen de la publicación va adjunta." if item.get("image") else "")
                    + " Identifica el producto, promoción o servicio del que trata, crúzalo con el catálogo y la "
                    "información del negocio (precio, disponibilidad, detalles) y atiéndelo como vendedor, "
                    "sin decir que leíste un enlace. Su pregunta de ahora es ESA publicación: tu respuesta debe "
                    "tratar sobre ese producto o servicio (qué es, qué incluye, precio y cómo adquirirlo). No "
                    "retomes ni insistas con temas u ofertas anteriores de la conversación (pruebas gratis, otros "
                    "productos) salvo que el cliente los pida. " + ask)
            else:
                notes.append(
                    f"El cliente compartió una publicación de {platform} de las cuentas OFICIALES de {company}, "
                    "pero no se pudo leer su contenido. " + ask)
        elif item["verdict"] == "other":
            notes.append(
                f"El cliente compartió un enlace de {platform} que NO pertenece a las cuentas oficiales de {company}."
                f"{content} Tómalo solo como referencia externa: no lo presentes como producto, precio ni promoción "
                f"de {company}. Pregúntale qué busca y ofrécele lo que {company} sí tiene. " + ask)
        else:
            notes.append(
                f"El cliente compartió un enlace de {platform} que no se pudo verificar como de {company}.{content} "
                "Tómalo solo como referencia; no asumas que es un producto de la empresa. " + ask)
    return "[ENLACE DE REDES, no lo menciones: " + " ".join(notes) + "]"
