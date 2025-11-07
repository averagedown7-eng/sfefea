# Paradex Advanced Averaging Down Bot

Un bot di trading automatizzato per Paradex che implementa una strategia di averaging down multi-tier con take profit trailing, persistenza su Google Sheets e notifiche Discord.

## Caratteristiche Principali

- **Event-Driven Architecture**: WebSocket real-time per prezzi BBO, fills, positions e orders
- **Strategia Multi-Tier**: 4 stage progressivi con moltiplicatori configurabili per amount e drawdown
- **Take Profit Avanzato**: Modalità fissa o trailing con floor protection dinamico
- **Persistenza Affidabile**: 4 fogli Google Sheets (Strategy Config, Cycle State, Backup State, Trade History)
- **Notifiche Discord**: Embeds formattati per ogni evento significativo
- **Resilienza**: Reconnect automatico con backoff esponenziale, idempotenza ordini, reconciliation posizioni

## Architettura

```
src/
├── main.ts                 # Entry point e bootstrap
├── auth/                   # Autenticazione Paradex
│   ├── onboarding.ts       # Onboarding JWT
│   └── jwt_manager.ts      # Refresh automatico ogni 3 minuti
├── ws/                     # WebSocket client
│   ├── client.ts           # Client con ping/pong e reconnect
│   ├── channels.ts         # Gestione canali
│   └── types.ts            # Tipi WebSocket
├── rest/                   # REST API clients
│   ├── base_client.ts      # Client base con retry logic
│   ├── trading.ts          # Ordini e trading
│   ├── account.ts          # Posizioni e balance
│   └── markets.ts          # BBO e market data
├── core/                   # Business logic
│   ├── engine.ts           # Engine principale
│   ├── strategy/           # Strategie trading
│   │   ├── averaging_down.ts
│   │   ├── trailing_tp.ts
│   │   ├── selectors.ts
│   │   └── types.ts
│   └── risk/               # Controlli rischio
│       └── risk_controls.ts
├── sheets/                 # Google Sheets integration
│   ├── client.ts           # Client con batching e quota management
│   └── types.ts            # Tipi Sheets
├── discord/                # Discord notifications
│   └── webhook.ts          # Webhook con embeds
└── utils/                  # Utilities
    ├── math.ts             # Calcoli matematici
    ├── idempotency.ts      # Generazione clientOrderId
    └── order_gate.ts       # Prevenzione ordini duplicati
```

## Setup

### 1. Installazione Dipendenze

```bash
npm install
```

### 2. Configurazione Google Sheets

Le credenziali Google Sheets sono gestite automaticamente dall'integrazione Replit. Devi solo:

1. Creare un nuovo Google Sheets document
2. Creare 4 fogli (sheets) con questi nomi esatti:
   - `Strategy Config`
   - `Cycle State`
   - `Backup State`
   - `Trade History`

3. Configurare gli header nei fogli:

**Strategy Config** (riga 1):
```
Symbol | Initial Capital % | Leverage | Drawdown % | Take Profit % | Trailing Profit Active | Trailing Drop % | Tier1_Max_Round | Tier1_Amount_Multiplier | Tier1_Drawdown_Multiplier | Tier2_Max_Round | Tier2_Amount_Multiplier | Tier2_Drawdown_Multiplier | Tier3_Max_Round | Tier3_Amount_Multiplier | Tier3_Drawdown_Multiplier | Tier4_Amount_Multiplier | Tier4_Drawdown_Multiplier
```

Esempio configurazione (riga 2):
```
BTC-USD-PERP | 10 | 1 | 2 | 3 | TRUE | 1 | 3 | 1.5 | 1 | 6 | 2 | 1.2 | 10 | 2.5 | 1.5 | 3 | 2
```

**Cycle State** (riga 1):
```
Current_Round | Current_Tier | Average_Price | Total_Size | Unrealized_PnL | Last_Buy_Price | Trailing_Active | Peak_Price | Last_Update | Entry_Prices | Entry_Sizes
```

**Backup State** (riga 1):
```
hasOpenPosition | CycleRound | TotalInvested | TotalQuantity | LastBuyPrice | TrailingActivated | HighestPrice | CurrentPrice | UnrealizedPnL | PnLPercentage | Timestamp
```

**Trade History** (riga 1):
```
Timestamp | Symbol | Action | Rounds_Completed | Total_Size | Avg_Entry_Price | Exit_Price | PnL_USD | PnL_Percentage | Duration_Minutes | Capital_Used
```

4. Copia l'ID del documento Google Sheets dall'URL:
   - URL esempio: `https://docs.google.com/spreadsheets/d/1ABC...XYZ/edit`
   - L'ID è: `1ABC...XYZ`

### 3. Configurazione Discord

Il webhook Discord è gestito automaticamente dall'integrazione Replit.

### 4. Variabili d'Ambiente

Crea un file `.env` basato su `.env.example`:

```bash
cp .env.example .env
```

Configura le seguenti variabili:

```env
# Paradex API
PARADEX_ONBOARDING_URL=https://api.paradex.trade/v1/auth/onboarding
PARADEX_REST_URL=https://api.paradex.trade/v1
PARADEX_WS_URL=wss://ws.paradex.trade/v1
PARADEX_ACCOUNT=your_ethereum_address
PARADEX_PRIVATE_KEY=your_private_key

# Trading
SYMBOL=BTC-USD-PERP

# Google Sheets (auto-gestito da Replit)
SHEETS_DOC_ID=your_sheets_document_id

# Discord (auto-gestito da Replit)
# DISCORD_WEBHOOK_URL=

# Optional
CONTROL_TOKEN=your_control_token
LOG_LEVEL=info
```

## Utilizzo

### Build e Start

```bash
npm run build
npm start
```

### Development

```bash
npm run dev
```

## Strategia di Trading

### Round 0 (Entry Iniziale)
- Quando flat (nessuna posizione aperta)
- Size = (Capitale Disponibile × Initial Capital %) × Leverage
- BUY market order

### Averaging Down
- Trigger: Prezzo ≤ Ultimo Entry × (1 - Drawdown% × Tier Multiplier)
- Size = Size Precedente × Tier Amount Multiplier
- Stage determinato dal numero di round:
  - Stage 1: Round ≤ Tier1_Max_Round
  - Stage 2: Round ≤ Tier2_Max_Round
  - Stage 3: Round ≤ Tier3_Max_Round
  - Stage 4: Round > Tier3_Max_Round

### Take Profit Fisso
- Se Trailing TP disattivo
- Trigger: Prezzo ≥ Average Price × (1 + TP%)
- SELL all market order

### Trailing Take Profit
- Attivazione: Prezzo ≥ Average Price × (1 + TP%)
- Tracking: Peak Price aggiornato continuamente
- Trigger chiusura: Prezzo ≤ max(TP Threshold, Peak × (1 - Drop%))
- Floor protection: Non chiude mai sotto il livello di TP fisso

## Limiti e Best Practices

### Quote Google Sheets API
- ~300 richieste/min per progetto
- ~60 richieste/min per utente
- Il bot implementa:
  - Write queue con batching
  - Exponential backoff su 429
  - Coalescing di scritture multiple

### Discord Webhook
- Max 10 embeds per messaggio
- Validazione JSON automatica
- Il bot invia notifiche per:
  - Round executed
  - TP hit (fisso o trailing)
  - Trailing activated
  - Errori critici

### Resilienza
- **WebSocket**: Ping/pong ogni 15s, backoff esponenziale (1s-60s), re-subscribe automatico
- **REST**: Retry con jitter su 429/5xx, max 3 tentativi
- **Ordini**: clientOrderId idempotente basato su hash parametri
- **Recovery**: Reconciliation posizione dopo ogni reconnect

## Sicurezza

- ✅ Non logga mai secrets o token
- ✅ JWT refresh automatico ogni 3 minuti
- ✅ Idempotenza ordini per prevenire duplicati
- ✅ Order gate per prevenire race conditions
- ✅ Validazione size e price prima di ogni ordine

## Troubleshooting

### Bot non si connette
- Verifica le credenziali Paradex in `.env`
- Controlla i log per errori di autenticazione
- Verifica che l'account Paradex sia attivo

### Ordini non vengono eseguiti
- Controlla i log per errori di validazione
- Verifica il capitale disponibile
- Controlla che non ci siano ordini pending

### Google Sheets non si aggiorna
- Verifica che il SHEETS_DOC_ID sia corretto
- Controlla i permessi del service account
- Verifica i nomi dei fogli

### Discord non riceve notifiche
- Verifica che il webhook URL sia corretto
- Controlla i log per errori 400/404

## Supporto

Per problemi o domande, controlla i log del bot che forniscono informazioni dettagliate su ogni operazione.

## License

MIT
