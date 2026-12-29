# Offline Mortgage & Loan Calculator

A local-first, single-page Progressive Web App. No account, backend, analytics, or cloud database.

## Interest method

One equivalent rate per payment period, partial periods prorated by days, interest rounded to cents, payment rounded up. Lender statements may differ.

## Requirements

- Windows 11, macOS, or Linux
- Visual Studio Code
- Node.js LTS (for the test runner and local development server)
- Git

## Run the starter project

1. Extract this folder somewhere convenient, such as `C:\Projects\offline-mortgage-calculator`.
2. Open the folder in Visual Studio Code.
3. Open **Terminal → New Terminal**.
4. Run `npm test` to verify the test runner works.
5. Run `npm run dev` and open the local address printed in the terminal.

The starter page is deliberately minimal. It confirms that the project runs locally before we add financial logic.

## Privacy and offline approach

- Calculations will run in the browser.
- Saved loans will use IndexedDB on the device.
- No server-side account or financial-data storage is planned.
- A local development server on `localhost` is sufficient for development and testing.
- iPhone PWA installation and service-worker offline support require a secure context. In practice, that means HTTPS for a non-localhost address. We will choose an approach that does not send loan data to a cloud service before implementing installation.

## Project rules

- Keep the calculation engine independent of the UI.
- Add automated tests before relying on any financial calculation.
- Round accrued interest per interval to cents and regular scheduled payments up to cents, keeping unrounded values for intermediate rate/ratio calculations.
- Keep all displayed money formatted to two decimal places.
