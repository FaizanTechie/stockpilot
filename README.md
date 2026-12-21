# StockPilot

Smart Inventory. Better Business.

StockPilot is an inventory workspace with a responsive dashboard and local inventory workflows.

## Current scope

This version is a browser-local demonstration. Data is stored in the current browser, with sample inventory on first use. It has no account system, shared database or private business workspaces. Do not use it for real business records.

- Dashboard with sales trends, stock health and recent transactions
- Product and category management, search and filtering
- Stock adjustments and movement history
- Multi-item sales and purchases with automatic stock updates
- Supplier directory and purchase history
- Reports and CSV exports

## Run locally

Use Node.js 24 and npm.

```sh
npm install
npm run dev
```

Open http://localhost:3000.

```sh
npm run typecheck
npm test
npm run build
```

## Stack

Next.js App Router, TypeScript, Tailwind CSS, Lucide React and Recharts.

## Deployment and database

The current version has no Supabase connection or authentication. A production multi-business release requires a properly implemented and verified backend before handling private data. No environment variables are required for the local demo.

## Screenshots

Screenshots can be added here after deployment.

## Links

Vercel demo deployment — https://stockpilot-xi-five.vercel.app

GitHub repository creation is pending.

## License

MIT. See LICENSE.

