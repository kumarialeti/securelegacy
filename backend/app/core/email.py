import smtplib
from email.message import EmailMessage
from typing import Optional, Tuple

from app.core.config import get_settings


def send_email_with_status(
    to_email: str,
    subject: str,
    text_body: str,
    html_body: Optional[str] = None,
) -> Tuple[bool, str]:
    """
    Send an email via SMTP configured in backend/.env.
    Returns (success, status_message). Never fabricates delivery success.
    """
    settings = get_settings()
    if not settings.SMTP_ENABLED:
        return False, "SMTP email delivery is not enabled (SMTP_ENABLED=false in backend/.env)."
    if not settings.SMTP_HOST or settings.SMTP_HOST == "smtp.example.com" or not to_email:
        return False, "SMTP host is not configured in backend/.env."

    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM_EMAIL
    msg["To"] = to_email
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            if settings.SMTP_USERNAME:
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True, "Sent"
    except smtplib.SMTPAuthenticationError:
        return False, "SMTP authentication failed. Check SMTP_USERNAME and SMTP_PASSWORD in backend/.env."
    except Exception as exc:
        return False, f"SMTP delivery failed: {type(exc).__name__}"


def send_email_if_configured(to_email: str, subject: str, body: str) -> bool:
    ok, _ = send_email_with_status(to_email, subject, body)
    return ok


def build_invitation_email(
    *,
    invited_name: str,
    owner_name: str,
    role: str,
    accept_url: str,
    expires_at_str: str,
    personal_message: str = "",
) -> Tuple[str, str]:
    msg_block = f'\nOwner Message:\n"{personal_message}"\n' if personal_message.strip() else ""
    text_body = (
        f"LEGACYGUARD — Your Digital Legacy. Securely Preserved.\n\n"
        f"Hello {invited_name},\n\n"
        f"{owner_name} has invited you to join LEGACYGUARD as a trusted {role}.\n"
        f"{msg_block}\n"
        f"Instructions to Accept & Create Your Account:\n"
        f"1. Open the secure invitation link below.\n"
        f"2. Verify ownership of this email address via one-time verification code.\n"
        f"3. Create your independent LEGACYGUARD account password.\n\n"
        f"Accept Invitation Link:\n{accept_url}\n\n"
        f"This single-use invitation expires on: {expires_at_str}\n\n"
        f"If you did not expect this invitation, you may safely ignore this email.\n"
    )

    msg_html = (
        f'<div style="margin:16px 0;padding:12px 16px;background:#F7F9FB;border-left:3px solid #397F78;'
        f'color:#263445;font-size:14px;"><strong>Message from {owner_name}:</strong><br/>{personal_message}</div>'
        if personal_message.strip()
        else ""
    )
    html_body = f"""<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#F7F9FB;font-family:Inter,Arial,sans-serif;color:#263445;">
    <div style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:6px;overflow:hidden;">
      <div style="background:#142B45;padding:20px 24px;color:#FFFFFF;">
        <div style="font-size:18px;font-weight:700;letter-spacing:0.5px;">LEGACY<span style="color:#397F78;">GUARD</span></div>
        <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">Your Digital Legacy. Securely Preserved.</div>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:#142B45;">You have been invited to LEGACYGUARD</h2>
        <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">
          Hello <strong>{invited_name}</strong>,
        </p>
        <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">
          <strong>{owner_name}</strong> has designated you as a trusted <strong>{role}</strong> on LEGACYGUARD.
        </p>
        {msg_html}
        <p style="font-size:13px;line-height:1.6;color:#64748B;margin:16px 0;">
          To accept this invitation, click the secure link below, verify ownership of your email address, and set your independent account password:
        </p>
        <div style="margin:20px 0;">
          <a href="{accept_url}" style="display:inline-block;background:#397F78;color:#FFFFFF;text-decoration:none;padding:11px 20px;border-radius:5px;font-size:14px;font-weight:600;">
            Accept Invitation &amp; Create Account
          </a>
        </div>
        <p style="font-size:12px;color:#64748B;margin:16px 0 0;">
          Or copy this link: <span style="color:#315A78;word-break:break-all;">{accept_url}</span>
        </p>
        <p style="font-size:12px;color:#D97706;margin:12px 0 0;">
          Single-use invitation expires: {expires_at_str}
        </p>
      </div>
    </div>
  </body>
</html>"""
    return text_body, html_body
