# Omaxe Mosaic Wall

A Python web service for the guest photo page, live mosaic wall, special-user registration, reveal controls and wall management. Photo records are stored in Neon Postgres, and the app attempts to copy images to Cloudinary. A copy in Neon is used if Cloudinary is unavailable.

## Run locally

Install dependencies with `python3 -m pip install -r requirements.txt`. Set `NEON_DATABASE_URL` and the Cloudinary environment variables in a private `.env` file, as described in [NEON_SETUP.md](NEON_SETUP.md) and [CLOUDINARY_SETUP.md](CLOUDINARY_SETUP.md). Start the server with `python3 server.py` and open `http://127.0.0.1:4174/`.

## Deploy on Render

Connect this repository as a Render Blueprint using `render.yaml`, or create a Python Web Service with:

- Build command: `pip install -r requirements.txt`
- Start command: `python server.py`
- Health check path: `/healthz`

Set `NEON_DATABASE_URL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in Render's environment settings. Values come from your Neon and Cloudinary dashboards; do not commit `.env`. For up to three optional fallback Cloudinary accounts, add `CLOUDINARY_CLOUD_NAME_FALLBACK_1`, `CLOUDINARY_API_KEY_FALLBACK_1`, and `CLOUDINARY_API_SECRET_FALLBACK_1`, repeating with `_FALLBACK_2` and `_FALLBACK_3`. Restart the service after changing variables. The Blueprint selects the free plan; choose an appropriate plan for the event's load.

Use one service instance: live wall notifications and the Cloudinary retry worker currently run inside the web process and do not coordinate across multiple instances. Existing wall data in the configured Neon database remains in place on deployment.

Pages on the deployed service:

- `/` — guest photo submission
- `/wall.html` — live wall
- `/permanent-photo.html` — special-user photo submission
- `/special-folder.html` — upload a folder of special-user photos, named by filename
- `/reveal.html` — logo reveal controls
- `/manage.html` — remove guests and special users from the wall

The management, reveal and special-user pages do not have authentication. Anyone who can reach their URLs can use them; restrict access before sharing a public deployment. Names alone identify special users, so people with the same name can replace each other's photo. Removing a user from the wall leaves their Cloudinary asset intact.
