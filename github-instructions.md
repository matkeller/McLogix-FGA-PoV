# Putting this project on GitHub

Steps to publish this project as a **new GitHub repository**. Nothing here has been run for you: the project folder is not a git repository yet.

## Step 0: Have these ready

- A GitHub account, and a way to authenticate. GitHub no longer accepts account passwords for git, so use one of these:
  - **GitHub CLI (easiest):** `brew install gh`, 
  - then `gh auth login`, and check with `gh auth status`.

- Git identity, if you have never committed on this Mac:
  ```bash
  git config --global user.name  "Your Name"
  git config --global user.email "you@example.com"
  ```

## Step 1: Make the project a git repo and check that no secrets get in

```bash
cd /Users/matkeller/Documents/Claude/mclogix-session1
git init -b main
```

Your `.env.local` and `.env.local.bak` hold real credentials. `.gitignore` should exclude them, so confirm that before adding anything:

```bash
git check-ignore -v .env.local .env.local.bak     # both should print a matching .gitignore rule
git add .
git ls-files | grep -i env                         # must print ONLY: .env.example
git ls-files | grep -c node_modules                # must print: 0
git status --short                                 # skim the list
```

- **If any `.env.local*` file appears in `git ls-files`, stop.** Run `git rm --cached <file>` and re-check before continuing.
- `package-lock.json` should be in the list. Keep it, so attendees get the same pinned versions.

Then commit:

```bash
git commit -m "Add McLogix 360 Auth0 FGA workshop 1"
```

## Step 2: Create a new, empty repo on GitHub and push to it

**2a. Create the repo.**

- In the browser: go to <https://github.com/new>, enter a repository name, and choose **Private** or **Public**.
- **Leave all the "Initialize this repository" options unticked:** no README, no `.gitignore`, no license. The project already has its own, and the repo must be empty for the push below to work.
- Click **Create repository**, then copy the URL it shows. HTTPS looks like `https://github.com/<owner>/<repo>.git`; SSH looks like `git@github.com:<owner>/<repo>.git`.

**2b. Push.**

```bash
git remote add origin https://github.com/matkeller/McLogix-FGA-Workshop1.git
git remote -v
git push -u origin main
```

*Alternative with the GitHub CLI*, which creates the repo, sets the remote, and pushes in one command (run it from the project folder after the commit in Step 1):

```bash
gh repo create <repo-name> --private --source=. --remote=origin --push
```

Use `--public` instead of `--private` if you want it public.

## Step 3: Check it on GitHub

- The README renders, including the diagram near the top (GitHub draws Mermaid itself).
- The file list has `.env.example` but no `.env.local` or `.env.local.bak`.
- `fga/`, `lib/`, `app/`, `postman_collection.json` and `package-lock.json` are all there.

## Step 4: After it's up

- **Fix the clone line in the README.** Quick start says `git clone <this repo> && cd <this repo>`. Replace the placeholder with your real URL.
- **Test as an attendee would.** In a scratch folder, run `git clone`, `npm i`, copy `.env.example` to `.env.local` and fill it in, then `npm run setup` and `npm run dev`. Your existing `.env.local` stays safe, because a fresh clone will not have one.

## If something goes wrong

- **"Permission denied" or a password prompt:** authentication failed. Run `gh auth login`, or switch the remote between HTTPS and SSH with `git remote set-url origin <other URL>`.
- **"Updates were rejected" or "fetch first":** the new repo is not empty, usually because a README, `.gitignore` or license was ticked at creation. Delete the repo on GitHub (Settings, then Danger Zone) and recreate it empty. Do not use `--force`.
- **Wrong remote URL:** run `git remote set-url origin <URL>`.
- **A secret got committed or pushed:** treat it as leaked and regenerate the Client Secret in the Auth0 FGA dashboard (Settings, then your client). Removing the file from history afterwards does not make it safe again.
