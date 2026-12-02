// Scripts read .env.local (git-ignored). Never log secrets.
try { process.loadEnvFile(".env.local"); } catch { /* fall back to real env */ }
