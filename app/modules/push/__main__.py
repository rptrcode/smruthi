"""CLI helper to generate VAPID keys for config.yaml."""

from __future__ import annotations

import argparse
import base64

from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization


def generate_vapid_keys() -> tuple[str, str]:
    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_bytes = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint,
    )
    priv_num = private_key.private_numbers().private_value.to_bytes(32, "big")
    pub_b64 = base64.urlsafe_b64encode(pub_bytes).rstrip(b"=").decode("ascii")
    priv_b64 = base64.urlsafe_b64encode(priv_num).rstrip(b"=").decode("ascii")
    return pub_b64, priv_b64


def main() -> None:
    parser = argparse.ArgumentParser(description="Smruthi Web Push utilities")
    parser.add_argument("--generate-vapid", action="store_true", help="Generate VAPID keypair for config.yaml")
    args = parser.parse_args()
    if args.generate_vapid:
        pub, priv = generate_vapid_keys()
        print("push:")
        print(f'  vapid_public_key: "{pub}"')
        print(f'  vapid_private_key: "{priv}"')
        print('  vapid_subject: "mailto:owner@smruthi.local"')
    else:
        parser.print_help()


if __name__ == "__main__":
    main()
