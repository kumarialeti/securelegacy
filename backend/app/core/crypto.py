"""
Cryptographic primitives for LegacyGuard:
- Argon2id key derivation (argon2-cffi low-level API)
- AES-256-GCM authenticated encryption with unique 96-bit nonces (cryptography.hazmat)
- Shamir Secret Sharing over GF(256) and Lagrange interpolation reconstruction
"""

import base64
import hashlib
import os
from typing import List, Tuple

from argon2.low_level import Type, hash_secret_raw
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings

settings = get_settings()

# AES-256 irreducible polynomial for GF(2^8): x^8 + x^4 + x^3 + x + 1 (0x11B)
_GF256_POLY = 0x11B


def _gf256_add(a: int, b: int) -> int:
    return a ^ b


def _gf256_mul(a: int, b: int) -> int:
    res = 0
    for _ in range(8):
        if b & 1:
            res ^= a
        hi_bit = a & 0x80
        a = (a << 1) & 0xFF
        if hi_bit:
            a ^= (_GF256_POLY & 0xFF)
        b >>= 1
    return res


def _gf256_pow(a: int, exp: int) -> int:
    res = 1
    base = a
    while exp > 0:
        if exp & 1:
            res = _gf256_mul(res, base)
        base = _gf256_mul(base, base)
        exp >>= 1
    return res


def _gf256_inv(a: int) -> int:
    if a == 0:
        raise ZeroDivisionError("Cannot invert 0 in GF(256)")
    return _gf256_pow(a, 254)


def derive_key_argon2id(secret_material: str, salt: bytes, length: int = 32) -> bytes:
    """Derive a 256-bit key using Argon2id."""
    return hash_secret_raw(
        secret=secret_material.encode("utf-8"),
        salt=salt,
        time_cost=settings.ARGON2_TIME_COST,
        memory_cost=settings.ARGON2_MEMORY_COST,
        parallelism=settings.ARGON2_PARALLELISM,
        hash_len=length,
        type=Type.ID,
    )


def generate_random_bytes(length: int = 32) -> bytes:
    return os.urandom(length)


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def encrypt_aes_gcm(key: bytes, plaintext: bytes, aad: bytes = b"") -> Tuple[bytes, bytes]:
    """Encrypt bytes with AES-256-GCM and a fresh 96-bit nonce."""
    if len(key) != 32:
        raise ValueError("AES-256-GCM requires a 32-byte key.")
    nonce = os.urandom(12)
    aesgcm = AESGCM(key)
    ciphertext = aesgcm.encrypt(nonce, plaintext, aad or None)
    return nonce, ciphertext


def decrypt_aes_gcm(key: bytes, nonce: bytes, ciphertext: bytes, aad: bytes = b"") -> bytes:
    """Decrypt bytes with AES-256-GCM."""
    if len(key) != 32:
        raise ValueError("AES-256-GCM requires a 32-byte key.")
    aesgcm = AESGCM(key)
    return aesgcm.decrypt(nonce, ciphertext, aad or None)


def split_secret_shamir(secret: bytes, threshold_k: int, total_n: int) -> List[Tuple[int, bytes]]:
    """
    Split a byte secret into `total_n` Shamir shares over GF(256)
    such that any `threshold_k` shares reconstruct the secret.
    Returns a list of (x_index, share_bytes) with x_index in 1..total_n.
    """
    if threshold_k < 1 or total_n < threshold_k or total_n > 255:
        raise ValueError("Invalid Shamir parameters: require 1 <= k <= n <= 255.")

    shares = [bytearray(len(secret)) for _ in range(total_n)]

    for byte_idx, secret_byte in enumerate(secret):
        # Random polynomial of degree k - 1 with constant term = secret_byte
        coeffs = [secret_byte] + list(os.urandom(threshold_k - 1))
        for share_pos in range(total_n):
            x = share_pos + 1
            y = 0
            # Horner's method in GF(256)
            for coeff in reversed(coeffs):
                y = _gf256_add(_gf256_mul(y, x), coeff)
            shares[share_pos][byte_idx] = y

    return [(i + 1, bytes(shares[i])) for i in range(total_n)]


def reconstruct_secret_lagrange(shares: List[Tuple[int, bytes]]) -> bytes:
    """
    Reconstruct the secret at x=0 using Lagrange interpolation over GF(256).
    `shares` is a list of (x_index, share_bytes) with unique x_index >= 1.
    """
    if not shares:
        raise ValueError("At least one share is required for reconstruction.")

    length = len(shares[0][1])
    x_coords = [s[0] for s in shares]
    if len(set(x_coords)) != len(x_coords):
        raise ValueError("Duplicate share indices provided.")
    if any(x <= 0 or x > 255 for x in x_coords):
        raise ValueError("Share indices must be in 1..255.")
    if any(len(s[1]) != length for s in shares):
        raise ValueError("All shares must have identical length.")

    # Precompute Lagrange basis polynomials evaluated at x = 0
    lagrange_coeffs = []
    for i, xi in enumerate(x_coords):
        num = 1
        den = 1
        for j, xj in enumerate(x_coords):
            if i == j:
                continue
            # (0 - xj) in GF(256) is xj
            num = _gf256_mul(num, xj)
            # (xi - xj) in GF(256) is xi ^ xj
            den = _gf256_mul(den, _gf256_add(xi, xj))
        lagrange_coeffs.append(_gf256_mul(num, _gf256_inv(den)))

    secret = bytearray(length)
    for byte_idx in range(length):
        acc = 0
        for i, (_, share_bytes) in enumerate(shares):
            acc = _gf256_add(acc, _gf256_mul(share_bytes[byte_idx], lagrange_coeffs[i]))
        secret[byte_idx] = acc

    return bytes(secret)


def b64e(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def b64d(data: str) -> bytes:
    return base64.b64decode(data.encode("ascii"))
