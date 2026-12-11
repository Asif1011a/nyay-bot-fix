class ServiceError(Exception):
    """An error that is safe to show. `code` is what the website reacts to."""

    def __init__(self, status: int, code: str, message: str, retry_after: int | None = None):
        super().__init__(code)
        self.status = status
        self.code = code
        self.message = message
        self.retry_after = retry_after

    def body(self) -> dict:
        return {"error": {"code": self.code, "message": self.message, "retry_after": self.retry_after}}


def busy(seconds: int) -> ServiceError:
    return ServiceError(429, "busy", "Clearstand is busy. Please try again shortly.", max(1, seconds))


def unavailable() -> ServiceError:
    return ServiceError(503, "unavailable", "Clearstand cannot answer right now. Please try again in a few minutes.")


def not_configured() -> ServiceError:
    return ServiceError(503, "not_configured", "The AI service is not set up on this server.")


def not_found() -> ServiceError:
    return ServiceError(404, "not_found", "That section is not in the library.")
