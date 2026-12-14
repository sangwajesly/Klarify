import os
import time
from threading import Lock
from typing import Any, Optional
from supabase import create_client, Client

_client_lock = Lock()
_supabase_client: Optional[Client] = None

_cache_lock = Lock()
_cache_store: dict[str, tuple[float, Any]] = {}


def get_supabase_client() -> Optional[Client]:
    """Return a shared singleton Supabase client so connections are reused across requests."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_KEY")
    if not url or not key:
        return None

    with _client_lock:
        if _supabase_client is None:
            _supabase_client = create_client(url, key)
    return _supabase_client


def ttl_cache_get(key: str) -> tuple[bool, Any]:
    """Return (hit, value) for a cached key if it has not expired."""
    now = time.monotonic()
    with _cache_lock:
        entry = _cache_store.get(key)
        if entry is None:
            return False, None
        expires_at, value = entry
        if expires_at > now:
            return True, value
        _cache_store.pop(key, None)
        return False, None


def ttl_cache_set(key: str, value: Any, ttl_seconds: float) -> None:
    """Store a value in the in-memory TTL cache."""
    expires_at = time.monotonic() + ttl_seconds
    with _cache_lock:
        _cache_store[key] = (expires_at, value)


def ttl_cache_invalidate(prefix: str = "") -> None:
    """Invalidate all cache entries matching prefix (or all entries if prefix is empty)."""
    with _cache_lock:
        if not prefix:
            _cache_store.clear()
            return
        to_delete = [k for k in _cache_store.keys() if k.startswith(prefix)]
        for k in to_delete:
            _cache_store.pop(k, None)
