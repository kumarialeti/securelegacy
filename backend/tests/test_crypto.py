import pytest

from app.core.crypto import (
    decrypt_aes_gcm,
    derive_key_argon2id,
    encrypt_aes_gcm,
    generate_random_bytes,
    reconstruct_secret_lagrange,
    split_secret_shamir,
)


def test_argon2id_kdf_determinism_and_salt_sensitivity():
    salt1 = generate_random_bytes(16)
    salt2 = generate_random_bytes(16)
    k1 = derive_key_argon2id("secret-passphrase", salt1, length=32)
    k1_repeat = derive_key_argon2id("secret-passphrase", salt1, length=32)
    k2 = derive_key_argon2id("secret-passphrase", salt2, length=32)
    assert len(k1) == 32
    assert k1 == k1_repeat
    assert k1 != k2


def test_aes_256_gcm_encrypt_decrypt_unique_nonces():
    key = generate_random_bytes(32)
    plaintext = b"Confidential Legacy Will & Deed Payload"
    nonce1, ct1 = encrypt_aes_gcm(key, plaintext, aad=b"asset-1")
    nonce2, ct2 = encrypt_aes_gcm(key, plaintext, aad=b"asset-1")

    assert nonce1 != nonce2
    assert ct1 != plaintext
    assert decrypt_aes_gcm(key, nonce1, ct1, aad=b"asset-1") == plaintext
    assert decrypt_aes_gcm(key, nonce2, ct2, aad=b"asset-1") == plaintext

    with pytest.raises(Exception):
        decrypt_aes_gcm(key, nonce1, ct1, aad=b"wrong-aad")


def test_shamir_secret_sharing_and_lagrange_reconstruction():
    secret = generate_random_bytes(32)
    shares = split_secret_shamir(secret, threshold_k=2, total_n=4)
    assert len(shares) == 4

    # Any 2 shares reconstruct the exact secret
    assert reconstruct_secret_lagrange([shares[0], shares[2]]) == secret
    assert reconstruct_secret_lagrange([shares[1], shares[3]]) == secret
    assert reconstruct_secret_lagrange([shares[0], shares[1], shares[3]]) == secret

    # A single share (below threshold k=2) does not reconstruct the secret
    assert reconstruct_secret_lagrange([shares[0]]) != secret
