from urllib.parse import urlparse

def get_domain(url: str) -> str:
    try:
        parsed = urlparse(url)
        return parsed.netloc.replace('www.', '').lower()
    except Exception:
        return ''
