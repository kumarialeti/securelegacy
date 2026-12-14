from sqlalchemy.orm import Session

from app.core.email import send_email_if_configured
from app.models.models import Notification, User


def create_notification(
    db: Session,
    *,
    user_id: str,
    category: str,
    title: str,
    message: str,
    send_email: bool = True,
) -> Notification:
    email_sent = False
    if send_email:
        user = db.query(User).filter(User.id == user_id).first()
        if user and user.email:
            email_sent = send_email_if_configured(
                to_email=user.email,
                subject=f"[LegacyGuard] {title}",
                body=message,
            )

    notif = Notification(
        user_id=user_id,
        category=category,
        title=title,
        message=message,
        is_read=False,
        email_sent=email_sent,
    )
    db.add(notif)
    db.flush()
    return notif
