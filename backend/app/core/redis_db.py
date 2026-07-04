import redis
from app.core.config import settings

class RedisConnection:
    """Redis connection manager."""
    
    def __init__(self):
        self.client = None
        
    def connect(self):
        """Establish connection to Redis."""
        if not self.client:
            self.client = redis.from_url(
                settings.REDIS_URL,
                decode_responses=True
            )
        return self.client
    
    def close(self):
        """Close Redis connection."""
        if self.client:
            self.client.close()
            self.client = None
    
    def get_client(self):
        """Get Redis client."""
        if not self.client:
            self.connect()
        return self.client


# Global Redis connection instance
redis_conn = RedisConnection()


def get_redis_client():
    """Get Redis client for dependency injection."""
    return redis_conn.get_client()
