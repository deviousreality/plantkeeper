# 🪴 PlantKeeper

<div align="center">

![PlantKeeper Logo](public/images/default-plant.jpg)

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://opensource.org/licenses/MIT)
[![Nuxt 3](https://img.shields.io/badge/Nuxt-3-00C58E.svg)](https://nuxt.com/)
[![Vue 3](https://img.shields.io/badge/Vue-3-42b883.svg)](https://vuejs.org/)
[![Vuetify 3](https://img.shields.io/badge/Vuetify-3-1867C0.svg)](https://vuetifyjs.com/)

A web application for plant enthusiasts to track care schedules, record history, and get weather-based recommendations.

</div>

## ✨ Features

- **🌿 Plant Inventory Management**: Keep track of all your plants with details like species, acquisition date, and care requirements
- **📅 Care Schedule Tracking**: Set watering and fertilizing intervals and get reminders for upcoming tasks
- **📝 Care History**: Record plant care activities with notes and timestamps
- **💡 Plant Care Tips**: Browse species-specific care tips or add your own
- **🌤️ Weather Integration**: Get current weather and forecasts with plant care recommendations based on conditions
- **👥 Multi-User Support**: Supports multiple user accounts with secure authentication
- **📱 Responsive UI**: Works on desktop and mobile devices with light/dark theme support
- **⭐ Favorites**: Mark your favorite plants for quick access

## 🛠️ Technologies Used

- **Frontend**: [Nuxt 3](https://nuxt.com/), [Vue 3](https://vuejs.org/), [Vuetify 3](https://vuetifyjs.com/), [Vite](https://vitejs.dev/)
- **Database**: [SQLite](https://www.sqlite.org/) via [better-sqlite3](https://github.com/WiseLibs/better-sqlite3)
- **Weather API**: [OpenWeatherMap API](https://openweathermap.org/api)
- **Authentication**: Local username/password authentication with [Better Auth](https://www.better-auth.com/)
- **Type Safety**: Strict TypeScript type checking with no `any` types

## 🚀 Getting Started

### Prerequisites

- Node.js 26.14.0 or a later 26.x release (see `.nvmrc`; run `nvm use` / `fnm use`)
- npm or yarn
- OpenWeatherMap API key (free tier works fine)

### Installation

1. Clone this repository:

   ```bash
   git clone https://github.com/yourusername/plantkeeper.git
   cd plantkeeper
   ```

2. Install dependencies:

   ```bash
   npm install
   # or
   yarn install
   ```

3. Copy `.env.example` to `.env` and configure the database path, OpenWeatherMap
   key, a persistent random `BETTER_AUTH_SECRET` of at least 32 characters, and
   `BETTER_AUTH_URL` as the exact HTTPS origin (without a trailing slash). Keep
   the secret private and stable across restarts. `PASSWORD_MIN_LENGTH` defaults
   to 8 and applies when a password is set, not to existing sign-ins.

4. If you have not already done so, choose a **new, unused** database path and
   initialize the new authentication database:

   ```bash
   npm run db-deploy -- --fresh-auth
   ```

   This refuses to overwrite an existing database. Existing accounts and plants
   are not migrated; retain the old database and its backups for rollback. Do not
   rerun this command against an already initialized database.

### Database Management

Several scripts are available for database management:

```bash
# Explicitly replace plant and taxonomy data with sample data.
# This requires an existing legacy user with ID 1 and deletes existing plants and related records.
npm run db-deploy -- --reset-data

# Run database migrations
npm run db-migrate

# Verify database schema integrity
npm run verify-db

# Reset a Better Auth password interactively
npm run auth-reset-password -- <username>
```

### Administrator recovery

Register the intended administrator account through the HTTPS application. On the server, using the same
`DATABASE_DIR` and `DATABASE_NAME`, designate that account with:

```bash
npm run auth-bootstrap-admin -- <username>
```

Only the first administrator can be bootstrapped this way; restart the browser
session after bootstrapping to refresh its role. To reset a password, verify
the requester's identity out of band; an unverified email address is not proof
of identity. An administrator can use Account recovery in the navigation, or
run the reset command on the server in an interactive terminal, entering and
confirming the temporary password at the hidden prompts:

```bash
npm run auth-reset-password -- <username>
```

Deliver the temporary password through a separate trusted channel. Never pass a
password as a command argument or record it in logs. Both reset paths revoke
existing sessions and require a password change at next sign-in; the console
path also recovers an administrator account.

### Development

1. Start the development server:

   ```bash
   npm run dev
   # or
   yarn dev
   ```

2. Use the HTTPS reverse proxy described below and open the configured HTTPS
   origin. Authentication requires secure cookies and a proxy-supplied client IP;
   direct HTTP access to Nitro is not a supported login setup.

3. Register a user or log in with an existing account

### Shared plant collection

All signed-in users can view and edit every plant and its related information,
including care, schedules, propagation, prices, personal records, and photos.
The original creator remains recorded when someone else makes an edit. Only
that creator can delete the plant, even if another user is an administrator;
the delete control is hidden for other users. Deleting related records while
editing a plant is available to all signed-in users.

Accounts share the same collection, so network access and registration should
be limited to people trusted to edit it.

### Type Safety & Code Quality

This project uses strict TypeScript configuration:

```bash
# Run type checking
npm run typecheck

# Run ESLint
npm run lint

# Fix ESLint issues automatically
npm run lint:fix
```

### Security Note

Registration is open to anyone who can reach the application. Email addresses
are unverified and cannot be used for recovery. Username sign-in is limited to
10 requests per client IP per 15 minutes, including successful attempts; users
sharing an IP also share the limit. Common passwords are rejected. Browser API
writes require a session-bound CSRF token and the configured origin. Deployment
and client certificate trust have not yet been verified; do not expose this
version to an untrusted network.

### VS Code Tasks

This project includes VS Code tasks to make development easier:

- **Start Development Server**: Runs the Nuxt development server
- **Reset Database**: Initializes the SQLite database with schema and sample data
- **Build for Production**: Creates a production build
- **Start Preview Server**: Runs the production build locally

To use these tasks in VS Code, press `Ctrl+Shift+P` and select "Tasks: Run Task", then choose the task you want to run.

### Production Deployment

The example `Caddyfile` serves `plantkeeper.local` using Caddy's internal
CA and proxies to `127.0.0.1:3000`. Resolve that hostname on authorized clients,
configure `BETTER_AUTH_URL` to match, install Caddy's public root certificate as
trusted on each client, and persist Caddy's data directory. Protect and back up
its CA private key; never distribute the private key. The proxy must overwrite
`X-PlantKeeper-Client-IP` as shown; local processes that can connect to Nitro
are inside the trusted proxy boundary.

For the local Windows deployment at `D:\www\plantkeeper`, `deploy.ps1` starts
Caddy if needed and checks HTTPS before completing the PM2 switch. Caddy proxies
to the fixed backend port, not a version-specific directory. The script does not
configure Caddy or PM2 to start automatically after a Windows restart.

1. Build for production:

   ```bash
   npm run build
   # or
   yarn build
   ```

2. Supply the persistent environment and start one instance with `HOST` or
   `NITRO_HOST` set to `127.0.0.1` and the port matching Caddy:

   ```bash
   node .dist/server/index.mjs
   ```

3. Alternatively manage the same single instance with PM2 after setting its
   environment:
   ```bash
   pm2 start .dist/server/index.mjs --name plantkeeper --instances 1
   ```

Before relying on a deployment, verify HTTPS from a trusted client, rejection
from an untrusted client, that Nitro is unreachable from the LAN, and that
the application, database, CA, and secret survive a restart. Back up the
database, CA state, and configuration securely and test restoration separately.
These deployment checks are not yet complete.

## 📂 Project Structure

```
plantkeeper/
├── .vscode/              # VS Code configuration
├── composables/          # Vue composable functions
│   └── useAuth.ts        # Authentication composable
├── data/                 # SQLite database storage (created on first run)
├── layouts/              # Layout components
│   ├── auth.vue          # Layout for auth pages
│   └── default.vue       # Default page layout
├── middleware/           # Nuxt middleware
│   ├── auth.ts           # Authentication route guard
│   └── guest.ts          # Guest-only route guard
├── pages/                # Application pages
│   ├── care-tips.vue     # Care tips page
│   ├── index.vue         # Dashboard/home page
│   ├── login.vue         # Login page
│   ├── plants/           # Plant management pages
│   ├── register.vue      # Registration page
│   └── weather.vue       # Weather page
├── plugins/              # Plugin configurations
│   └── vuetify.ts        # Vuetify configuration
├── public/               # Public static assets
├── server/               # Server-side code
│   ├── api/              # API endpoints
│   ├── scripts/          # Utility scripts
│   └── utils/            # Server utilities
│       └── db.ts         # Database utilities
├── .env                  # Environment variables (create from .env.example)
├── .env.example          # Example environment variables
├── app.vue               # Root application component
├── CONTRIBUTING.md       # Contribution guidelines
├── LICENSE               # MIT License
├── nuxt.config.ts        # Nuxt configuration
└── README.md             # This file
```

## 🤝 Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📜 License

This project is open source and available under the [MIT License](LICENSE).

## 🙏 Acknowledgements

- [Vuetify](https://vuetifyjs.com/) for UI components
- [OpenWeatherMap](https://openweathermap.org/) for weather data
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) for database functionality
- [Nuxt](https://nuxt.com/) for the Vue framework
- All the plant enthusiasts whose passion inspired this project

## Migrations

Added migration script to rollup or rollback changes

> npm run migrate
> \# Apply new migrations
> npm run migrate:down # Rollback last migration

Integrate with Deployment
On deploy: Run npm run migrate after code deployment to apply schema changes.
Back up your DB first: Always back up plant-keeper.db before running migrations.
Test locally: Run migrations on a copy of your DB to verify.

Naming: Use timestamps or numbers (e.g., 001*, 002*) for migration files to ensure order.
Transactions: Wrap each migration in a transaction for safety.
Down Migrations: Always provide a down function to rollback.
Version Control: Commit migration files to your repo.
Environment Awareness: In db.ts, ensure you use the file-based DB in production (not :memory:).
Error Handling: Add try/catch in the runner for better error messages.
Summary
This custom system is lightweight, uses your existing better-sqlite3 setup, and integrates with your Nuxt project. It tracks applied migrations, supports up/down, and is safe for production when combined with backups. If you need more features (e.g., SQL file support), you can extend the loader.

If you run into issues or need help with a specific migration, share more details!
