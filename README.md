# AI Mystery Shopper MVP (Signup Friction)

A hackathon-ready prototype:
- Mock signup flow: `/mock-signup`
- Playwright agent runs the flow, captures screenshots + step logs
- Rules-based friction detector computes a friction score + events
- Optional AI report generation (OpenAI-compatible) outputs strict JSON
- Dashboard shows runs, replay timeline, friction report, recommendations

## Prereqs
- Node.js 18+
- (First time) Playwright browsers

## Setup
```bash
npm install
npx playwright install
npm run dev
```

Open:
- Dashboard: http://localhost:3000
- Mock signup: http://localhost:3000/mock-signup

## Run a test
From the dashboard, click **Run Mystery Shopper**.

Or run via CLI:
```bash
# in another terminal while `npm run dev` is running
RUN_ID=$(node -e "console.log(new Date().toISOString().replace(/:/g,'-')+'-'+Math.random().toString(16).slice(2,10))")
RUN_ID=$RUN_ID TARGET_URL=http://localhost:3000/mock-signup npm run shopper:run
```

Artifacts are saved to:
`./artifacts/runs/<runId>/run.json` and `./artifacts/runs/<runId>/screenshots/`

## AI report (optional)
Create `.env.local`:
```bash
OPENAI_API_KEY=your_key_here
# Optional overrides:
# OPENAI_MODEL=gpt-4o-mini
# OPENAI_BASE_URL=https://api.openai.com/v1
```

Then in the run detail page click **Generate AI Report**.

If no key is set, the app will generate a heuristic report instead.

## Notes
This MVP uses DOM-based extraction (no OCR) for speed and reliability in a hackathon.

## Upgrades
- Target URL input (run against any reachable signup URL)
- Baseline + compare (before/after)
- Network + console telemetry captured in run.json
- Download bundle zip (run.json/report.json/screenshots)
- Friction breakdown visualization

## Dynamic capture mode
If you run against a non-local URL (not `localhost/mock-signup`), the runner switches to **dynamic-capture** mode:
- Captures screenshots + step log
- Tries to navigate to Signup and Login surfaces (links/buttons)
- Does not guarantee completing signup (forms may require human input / CAPTCHA)

