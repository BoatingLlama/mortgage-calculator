Mortgage Calculator Update: Edit Existing Entries

Files in this update:
- src/app.js
- src/styles.css

Install:
1. Extract these files into C:\Projects\offline-mortgage-calculator
2. Allow overwriting the existing files.
3. In PowerShell, from the project folder run:
   npm.cmd test
   npm.cmd run build
   npm.cmd run dev

Features:
- Edit existing future extra payments (one-time or recurring)
- Edit historical payments
- Edit historical or future interest-rate changes
- Save changes updates the existing entry and recalculates the mortgage
- Cancel edit returns the form to add mode
- Existing Remove buttons remain

The update preserves the existing save/open mortgage-file behavior.
