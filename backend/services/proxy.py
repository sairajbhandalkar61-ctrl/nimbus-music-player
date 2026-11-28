import ipaddress
import urllib.parse
from typing import AsyncGenerator
import httpx
from fastapi import HTTPException, Request, Response
from fastapi.responses import StreamingResponse

ALLOWED_DOMAINS = [
    "audio-ssl.itunes.apple.com",
    "apple.com",
    "mzstatic.com",
]

ARCHIVE_DOMAINS = [
    "archive.org",
]


def _host_matches(hostname: str, domains: list[str]) -> bool:
    return any(hostname == d or hostname.endswith("." + d) for d in domains)


def is_allowed_audio_url(url_str: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(url_str)
        if parsed.scheme not in ("http", "https"):
            return False
        hostname = (parsed.hostname or "").lower()
        return _host_matches(hostname, ALLOWED_DOMAINS)
    except Exception:
        return False


def is_allowed_archive_url(url_str: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(url_str)
        if parsed.scheme not in ("http", "https"):
            return False
        hostname = (parsed.hostname or "").lower()
        return _host_matches(hostname, ARCHIVE_DOMAINS)
    except Exception:
        return False


def is_safe_public_url(url_str: str) -> bool:
    """Validate HTTP/HTTPS URL and reject loopback/private hosts to prevent SSRF."""
    try:
        parsed = urllib.parse.urlparse(url_str)
        if parsed.scheme not in ("http", "https"):
            return False
        hostname = (parsed.hostname or "").strip().lower()
        if not hostname or hostname in ("localhost", "ip6-localhost") or hostname.endswith(".local"):
            return False
        try:
            ip = ipaddress.ip_address(hostname)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        except ValueError:
            pass
        return True
    except Exception:
        return False


async def _stream_remote_audio(
    url: str,
    request: Request | None,
    default_content_type: str = "audio/mp4",
    cache_control: str = "public, max-age=86400",
    is_live: bool = False,
) -> Response:
    """Shared HTTP Range-capable CORS audio stream proxy."""
    req_headers = {"User-Agent": "NimbusMusicPlayer/1.0"}
    client_range = request.headers.get("range") if (request is not None and not is_live) else None
    if client_range:
        req_headers["Range"] = client_range

    timeout = httpx.Timeout(connect=10.0, read=60.0 if is_live else 25.0, write=10.0, pool=10.0)
    client = httpx.AsyncClient(timeout=timeout, follow_redirects=True)
    try:
        upstream_req = client.build_request("GET", url, headers=req_headers)
        upstream_resp = await client.send(upstream_req, stream=True)

        if upstream_resp.status_code >= 400:
            status_code = upstream_resp.status_code
            await upstream_resp.aclose()
            await client.aclose()
            raise HTTPException(
                status_code=502 if status_code >= 500 else status_code,
                detail=f"Upstream audio returned status {status_code}",
            )

        async def stream_generator() -> AsyncGenerator[bytes, None]:
            try:
                async for chunk in upstream_resp.aiter_bytes(chunk_size=32768 if is_live else 65536):
                    yield chunk
            except Exception:
                return
            finally:
                await upstream_resp.aclose()
                await client.aclose()

        raw_type = (upstream_resp.headers.get("content-type") or "").split(";")[0].strip()
        content_type = raw_type if raw_type and raw_type != "application/octet-stream" else default_content_type

        response_headers = {
            "Accept-Ranges": "none" if is_live else "bytes",
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Range, Content-Type, Accept",
            "Access-Control-Expose-Headers": "Content-Range, Content-Length, Accept-Ranges",
            "Cache-Control": "no-store" if is_live else cache_control,
            "Content-Type": content_type,
        }

        if not is_live:
            if "content-range" in upstream_resp.headers:
                response_headers["Content-Range"] = upstream_resp.headers["content-range"]
            if "content-length" in upstream_resp.headers:
                response_headers["Content-Length"] = upstream_resp.headers["content-length"]

        return StreamingResponse(
            stream_generator(),
            status_code=200 if is_live else upstream_resp.status_code,
            headers=response_headers,
            media_type=content_type,
        )
    except HTTPException:
        raise
    except httpx.HTTPError as e:
        await client.aclose()
        raise HTTPException(status_code=502, detail=f"Error streaming upstream audio: {e}")


async def proxy_audio_stream(url: str, request: Request) -> Response:
    if not is_allowed_audio_url(url):
        raise HTTPException(
            status_code=403,
            detail="Forbidden audio host. Only Apple Music / iTunes preview hosts are permitted.",
        )
    return await _stream_remote_audio(url, request, default_content_type="audio/mp4")


async def proxy_audius_stream(stream_url: str, request: Request) -> Response:
    return await _stream_remote_audio(
        stream_url,
        request,
        default_content_type="audio/mpeg",
        cache_control="public, max-age=3600",
    )


async def proxy_live_radio_stream(stream_url: str, request: Request) -> Response:
    if not is_safe_public_url(stream_url):
        raise HTTPException(status_code=403, detail="Invalid or restricted live stream URL.")
    return await _stream_remote_audio(
        stream_url,
        request,
        default_content_type="audio/mpeg",
        cache_control="no-store",
        is_live=True,
    )


async def proxy_archive_stream(stream_url: str, request: Request) -> Response:
    if not is_allowed_archive_url(stream_url):
        raise HTTPException(status_code=403, detail="Forbidden archive host. Only archive.org URLs permitted.")
    return await _stream_remote_audio(
        stream_url,
        request,
        default_content_type="audio/mpeg",
        cache_control="public, max-age=86400",
    )
