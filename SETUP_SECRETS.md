# Setup Secrets

Questo bot richiede le seguenti variabili d'ambiente per funzionare:

## Paradex Credentials (Obbligatorie)

- `PARADEX_ACCOUNT`: Il tuo indirizzo Ethereum per Paradex
- `PARADEX_PRIVATE_KEY`: La chiave privata del tuo account (opzionale, dipende dall'implementazione di onboarding)

## Google Sheets (Gestito automaticamente da Replit)

Le credenziali Google Sheets sono gestite automaticamente dall'integrazione Replit.
Devi solo fornire:

- `SHEETS_DOC_ID`: L'ID del tuo documento Google Sheets

Per trovare l'ID:
1. Apri il tuo Google Sheets
2. Guarda l'URL: `https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit`
3. Copia `YOUR_SHEET_ID`

## Discord (Gestito automaticamente da Replit)

Il webhook Discord è gestito automaticamente dall'integrazione Replit.

## Configurazione Opzionale

- `SYMBOL`: Il symbol di trading (default: BTC-USD-PERP)
- `LOG_LEVEL`: Livello di logging (default: info)
- `CONTROL_TOKEN`: Token per API di controllo (opzionale)

## URL Paradex (Pre-configurate)

Queste sono già configurate nel codice ma possono essere sovrascritte:

- `PARADEX_ONBOARDING_URL`: https://api.paradex.trade/v1/auth/onboarding
- `PARADEX_REST_URL`: https://api.paradex.trade/v1
- `PARADEX_WS_URL`: wss://ws.paradex.trade/v1
