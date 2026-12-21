# Trip Expense Tracker

A modern, easy-to-use expense tracker for trips. It runs entirely in the browser — no build step, account, or backend required.

## Features

- Add, edit, and delete expenses in seconds
- Track total spending, today's spending, and remaining trip budget
- Category breakdown for food, transport, stay, activities, shopping, health, and more
- Search and filter expenses
- Multiple currencies, with INR selected by default
- Automatic on-device saving with IndexedDB (mirrored to `localStorage`) — no CSV transfer needed for everyday use
- Export expenses to CSV for backup or spreadsheet use
- Responsive design for phones and desktops, including dark mode
- Installable as a Progressive Web App (PWA) and works offline after the first visit

## Install on your phone

- **iPhone:** Open the live site in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** Open the live site in Chrome and choose **Install app** or **Add to Home screen** when prompted.

After the first online visit, the app shell is cached so the tracker opens and works offline. Your expenses remain saved on that device.

## Run locally

Open `index.html` in a browser, or start a small local server:

```bash
python3 -m http.server 8000
```

Then visit <http://localhost:8000>.

## Publish with GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages**.
3. Choose **Deploy from a branch**, select your main branch and the root folder, then save.

## Data note

Expenses are stored only in the current browser on the current device. Use **Export CSV** regularly if you want a backup.
