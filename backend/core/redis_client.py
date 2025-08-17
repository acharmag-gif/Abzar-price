from django_redis import get_redis_connection
from contextlib import contextmanager
import time

def rds():
    return get_redis_connection("default")

@contextmanager
def redis_lock(key: str, ttl: int = 15, wait_timeout: int = 10, poll: float = 0.05):
    """
    قفل ساده توزیع شده با SET NX EX
    ttl: عمر قفل
    wait_timeout: حداکثر زمان صبر
    """
    conn = rds()
    lock_key = f"lock:{key}"
    deadline = time.time() + wait_timeout
    got = False
    try:
        while time.time() < deadline:
            if conn.set(lock_key, "1", nx=True, ex=ttl):
                got = True
                break
            time.sleep(poll)
        yield got
    finally:
        if got:
            try:
                conn.delete(lock_key)
            except Exception:
                pass
