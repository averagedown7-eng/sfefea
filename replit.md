# Paradex Advanced Averaging Down Trading Bot

## Overview
Bot di trading automatizzato per Paradex che implementa una strategia di averaging down multi-tier con take profit trailing, persistenza su Google Sheets e notifiche Discord.

## Recent Changes
- 2025-11-07: Creazione completa del progetto con architettura TypeScript/Node.js
- Implementato sistema event-driven con WebSocket per BBO, fills, positions, orders
- Strategia averaging down a 4 tier con moltiplicatori configurabili
- Take profit fisso e trailing con floor protection
- Integrazione Google Sheets per persistenza (4 fogli)
- Integrazione Discord per notifiche real-time
- Sistema di resilienza con reconnect, retry, idempotenza ordini

## Project Architecture

### Core Components
- **Authentication**: JWT con refresh automatico ogni 3 minuti
- **WebSocket**: Client event-driven con ping/pong e reconnect automatico
- **REST API**: Trading, account, markets con retry logic
- **Strategy Engine**: Averaging down multi-tier e trailing TP
- **Persistence**: Google Sheets con batching e quota management
- **Notifications**: Discord webhook con embeds formattati

### Directory Structure
```
src/
├── main.ts                 # Entry point
├── auth/                   # Paradex authentication
├── ws/                     # WebSocket client
├── rest/                   # REST API clients
├── core/                   # Trading engine e strategie
├── sheets/                 # Google Sheets integration
├── discord/                # Discord notifications
└── utils/                  # Utilities
```

## Configuration

### Environment Variables
- `PARADEX_ONBOARDING_URL`: URL onboarding Paradex
- `PARADEX_REST_URL`: URL REST API Paradex
- `PARADEX_WS_URL`: URL WebSocket Paradex
- `PARADEX_ACCOUNT`: Account Ethereum
- `PARADEX_PRIVATE_KEY`: Private key per firma
- `SYMBOL`: Symbol trading (es. BTC-USD-PERP)
- `SHEETS_DOC_ID`: ID documento Google Sheets
- `LOG_LEVEL`: Livello log (default: info)

### Google Sheets Structure
4 fogli richiesti:
1. **Strategy Config**: Configurazione strategia (1 riga)
2. **Cycle State**: Stato ciclo corrente
3. **Backup State**: Backup stato
4. **Trade History**: Storico trade completati

### Integrations
- Google Sheets: Connesso tramite Replit integration (conn_google-sheet_01K9F4RKF3ZY9WGZ08DPQG9PAS)
- Discord: Connesso tramite Replit integration (conn_discord_01K9F4S3YRJW55521JF0Z6T08Y)

## Trading Strategy

### Multi-Tier System
- **Tier 1**: Round 1 - Tier1_Max_Round
- **Tier 2**: Round Tier1_Max_Round+1 - Tier2_Max_Round
- **Tier 3**: Round Tier2_Max_Round+1 - Tier3_Max_Round
- **Tier 4**: Round > Tier3_Max_Round

Ogni tier ha:
- Amount Multiplier: moltiplicatore size per prossimo round
- Drawdown Multiplier: moltiplicatore drawdown threshold

### Take Profit
- **Fisso**: Chiude quando prezzo >= AvgEntry × (1 + TP%)
- **Trailing**: Si attiva a TP%, traccia peak, chiude quando prezzo <= max(TP threshold, Peak × (1 - Drop%))

## Technical Details

### Resilienza
- WebSocket: Reconnect con backoff esponenziale (1s-60s cap)
- REST: Retry su 429/5xx con jitter
- Ordini: clientOrderId idempotente (hash parametri)
- Recovery: Reconciliation posizione dopo reconnect

### Performance
- Event-driven: nessun polling
- Write queue per Google Sheets con batching
- Order gate per prevenire duplicati

## Dependencies
- TypeScript 5.3+
- Node.js 18+
- ws, undici, pino, googleapis, dotenv

## Next Steps
- Aggiungere API HTTP per controllo remoto
- Dashboard web real-time
- Supporto multi-symbol
- Stop-loss dinamico
- Sistema di backtesting
