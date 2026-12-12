# Rollback

## Mating check: mares from inventory

`FEATURE_MATING_MARE_INVENTORY` defaults on. Set it to `off` and restart the API so `/api/features` returns `matingMareInventory: false`. The mating check then hides the inventory picker and keeps the typed-in mare form (and the saved My mares list, when the owner has one). No horse records are written from this screen.
