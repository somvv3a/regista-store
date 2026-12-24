# Regista Store data backup - 2026-12-24 (UTC)

Source: https://mryslbdmcqzgpeednjuq.supabase.co

| file | rows | bytes |
| --- | ---: | ---: |
| products.json | 172 | 103844 |
| settings.json | 2 | 1944 |
| product_views.json | 172 | 13967 |
| orders.json.enc | 9 | 3520 |

products, settings, product_views: read with the publishable key.

orders.json.enc is the orders table encrypted with AES-256-CBC
(pbkdf2, 200000 iterations, salted) under the passphrase in the
BACKUP_PASSPHRASE repository secret and in the owner's vault.
This repository is public, so orders are never stored here in the clear.

To restore the orders:

    openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in orders.json.enc -out orders.json -pass stdin <<< "$BACKUP_PASSPHRASE"

Live reads use the SUPABASE_SERVICE_ROLE_KEY repository secret.
