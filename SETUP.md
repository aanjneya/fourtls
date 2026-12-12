# Setup Guide — Running Walter Locally & Live

This guide lists every credential you need to run Walter in **live mode** (real OpenAI/Anthropic agents + real SMTP/IMAP supplier emails), where to get each key, and how to start the app.

---

## 1. Prerequisites

- **Python 3.12+**
- **Node.js 22.12+** (with `npm`)

---

## 2. Create `.env`

Copy `.env.example` to `.env` in the repository root (`.env` is gitignored — never commit it):

```bash
cp .env.example .env
```

### A. LLM API Key (Required — pick one)

| Variable | How to get it |
| :--- | :--- |
| `OPENAI_API_KEY` | Create a project API key at [platform.openai.com/api-keys](https://platform.openai.com/api-keys). Set `LLM_PROVIDER=openai` and `OPENAI_MODEL=gpt-5.4-mini`. |
| `ANTHROPIC_API_KEY` | Create an API key at [console.anthropic.com](https://console.anthropic.com/). Set `LLM_PROVIDER=anthropic` and `ANTHROPIC_MODEL=claude-sonnet-4-5`. |

### B. Email Credentials (Required for live supplier RFQs & negotiation)

Walter sends real RFQ / counter-offer / PO emails over **SMTP** and polls **IMAP** for supplier replies every 15 seconds.

| Variable | Value / How to get it |
| :--- | :--- |
| `MAIL_ADDRESS` | Your full sender email address (e.g. `you@gmail.com`), registered as the team sender in the Lio portal. |
| `MAIL_PASSWORD` | For Gmail: enable **2-Step Verification**, generate a 16-character **App Password** at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), and paste it **without spaces**. Never use your normal account password. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURITY` | For Gmail: `smtp.gmail.com` / `587` / `starttls` |
| `IMAP_HOST` / `IMAP_PORT` | For Gmail: `imap.gmail.com` / `993` *(Also enable IMAP in Gmail: **Settings → See all settings → Forwarding and POP/IMAP → Enable IMAP**.)* |

> **Network note**: Some university/venue Wi-Fi networks block outbound SMTP ports (`587`/`465`), causing `SMTPServerDisconnected`. Switch to a mobile hotspot or VPN if that happens.

### C. Live Mode Flags

```bash
MOCK_MODE=false       # Set true for offline/zero-token demo mode
CHASER_SEND=true      # Set false to keep outbound email in draft-only mode
```

### D. Optional Keys (Walter works cleanly without these)

- `PORTAL_API_TOKEN` — Copy from the Lio portal **Settings** page to sync live portal drops.
- `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, `LANGFUSE_BASE_URL` — Optional telemetry from [cloud.langfuse.com](https://cloud.langfuse.com) (**Settings → API Keys**). Automatically skipped when omitted.

---

## 3. Ready-to-Paste Live `.env` Template

```bash
MOCK_MODE=false
CHASER_SEND=true

# LLM (OpenAI or Anthropic)
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-5.4-mini
# ANTHROPIC_API_KEY=sk-ant-...
# ANTHROPIC_MODEL=claude-sonnet-4-5

# Gmail SMTP / IMAP
MAIL_ADDRESS=your-email@gmail.com
MAIL_PASSWORD=xxxxxxxxxxxxxxxx
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURITY=starttls
IMAP_HOST=imap.gmail.com
IMAP_PORT=993

# Optional
PORTAL_API_TOKEN=
LANGFUSE_PUBLIC_KEY=
LANGFUSE_SECRET_KEY=
```

---

## 4. Run Walter

From the repository root:

```bash
./scripts/walter.sh
```

Then open **http://127.0.0.1:5177/** in your browser:
- The launcher builds `walter/`, starts the FastAPI backend on port `8017` (loading your `.env`), and serves Walter OS on port `5177`.
- Click **New Order** in the top bar (or **New order** on **Supply network**) to send live supplier RFQs and watch negotiations run end-to-end.

### Restarting After Editing `.env`

Stop both the frontend proxy and backend process before re-launching:

```bash
pkill -f "walter/server.py" || true
pkill -f "backend.app.main" || true
./scripts/walter.sh
```

### Offline / Zero-Token Demo Mode

- Open **http://127.0.0.1:5177/?mock=1** for a browser-only frozen snapshot, or set `MOCK_MODE=true` and `CHASER_SEND=false` in `.env`.
