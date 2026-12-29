# BoatingLlama Notes

If you've stumbled across this project, welcome!

I originally started this project to build my dad a simple mortgage calculator. The entire thing has been vibe coded, and I'm learning as I go, fixing bugs and improving things whenever I come across them.

I'm new to GitHub and open-source development, so I'm still figuring out the ropes. If you find a bug, have an idea, or want to contribute, feel free to let me know.

I consider this project open source, and I'm happy for others to use it, modify it, or build upon it. Have at it!

# Offline Mortgage & Loan Calculator

A local-first, single-page Progressive Web App. No account, backend, analytics, or cloud database.

## Features

- Mortgage and loan calculations.
- Historical payment support.
- Extra payment calculations.
- Payoff projections.
- Local-first design with no cloud financial-data storage.

## Interest method

Interest is calculated using an equivalent rate per payment period, with partial periods prorated by actual calendar days. Accrued interest is rounded to cents at each interval, and scheduled payments are rounded up to the nearest cent.

Actual lender calculations may differ due to compounding conventions, payment timing, rounding practices, or other contractual terms. This calculator is intended as an independent estimation and planning tool, not a replacement for your lender's official figures.

## Requirements

- Windows 11, macOS, or Linux
- Visual Studio Code
- Node.js LTS
- Git

## Run the project

1. Clone or download this repository.
2. Open the project folder in Visual Studio Code.
3. Open **Terminal → New Terminal**.
4. Run `npm install` to install the required dependencies.
5. Run `npm test` to execute the automated tests.
6. Run `npm run dev` and open the local address printed in the terminal.

Use `npm run build` to generate the production version.

## Privacy and offline approach

- Calculations run in the browser.
- Saved loans use IndexedDB on the device.
- No server-side account or financial-data storage is planned.
- A local development server on `localhost` is sufficient for development and testing.
- iPhone PWA installation and service-worker offline support require a secure context. In practice, that means HTTPS for a non-localhost address.
- The goal is to keep financial information on the user's device rather than sending it to a cloud service.

## Project status

This project is actively being developed and tested.

The calculation engine includes automated tests covering interest calculations, payment schedules, historical payments, extra payments, and payoff projections.

Features and calculations may change as the project evolves. Contributions, bug reports, and suggestions are welcome.

## Project rules

- Keep the calculation engine independent of the UI.
- Add automated tests before relying on any financial calculation.
- Round accrued interest per interval to cents and regular scheduled payments up to cents, keeping unrounded values for intermediate rate/ratio calculations.
- Keep all displayed money formatted to two decimal places.
