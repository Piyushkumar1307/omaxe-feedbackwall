# Neon database setup

Copy the connection string from the Neon console's Connect dialog into `NEON_DATABASE_URL` in `.env`, then restart `python3 server.py`. The connection string is private and should never be committed or shared in chat. Install the Python dependency with `python3 -m pip install -r requirements.txt` if needed.

The server requires Neon for photo metadata, photo fallback data and wall settings. It does not create or switch to a local database if Neon is unavailable.

Special users receive a generated stable ID; a name match (ignoring case and extra spaces) updates that special user's photo from either upload page. Names are not authentication: two people using the same name can update the same special user's photo. The management page is `/manage.html`; it removes entries from the wall and Neon, while leaving their Cloudinary files intact. The page is not password-protected, so restrict access to the app network.
