# Tidebound server

One small program that serves the game and puts everyone who opens the page into the same ocean.
Players need no account. They open the address, type a name and play.

## Try it on your own computer

You need Node.js 18 or newer (https://nodejs.org).

    npm install
    npm start

Open http://localhost:3000 in two browser windows and you will meet yourself.

## Put it on the internet with Render

`render.yaml` tells Render how to run everything.

1. Go to https://dashboard.render.com and sign in with GitHub.
2. Click **New**, then **Blueprint**.
3. Click **Connect** next to this repository.
4. Give it a name and click **Deploy Blueprint**.
5. When it is ready, open the `tidebound` service. The address at the top is the game. Share it.

On the free plan the site falls asleep after 15 quiet minutes. The first visitor then waits about a minute.
The free plan includes 5 GB of traffic a month. If no payment method is saved, Render pauses the site when that runs out.

Any other host that runs Node.js **and allows WebSockets** works too: build with `npm install`, start with `npm start`.
Run only one copy ("instance") of the server. Two copies would be two separate oceans.

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 3000 | Set by most hosts for you |
| `MAX_PLAYERS` | 24 | How many people can be in at once |

`/health` answers `ok` and the number of players.

## Good to know

- Anyone with the address can join and chat. There are no passwords and no chat filter.
- The server stores nothing. Each player's progress is saved in their own browser.
